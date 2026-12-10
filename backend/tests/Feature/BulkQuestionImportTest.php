<?php

namespace Tests\Feature;

use App\Models\EntranceExam;
use App\Models\Question;
use App\Models\QuestionType;
use App\Models\SchoolClass;
use App\Models\Subject;
use App\Models\User;
use App\Services\Testing\Import\ImportTemplates;
use App\Services\Testing\QuestionBankService;
use Database\Seeders\CatalogSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Illuminate\Testing\TestResponse;
use RuntimeException;
use Tests\TestCase;

/** Bulk import from CSV / Word is all or nothing: one bad question means nothing is saved. */
class BulkQuestionImportTest extends TestCase
{
    use RefreshDatabase;

    private User $admin;

    private ImportTemplates $templates;

    protected function setUp(): void
    {
        parent::setUp();
        Storage::fake('public');
        $this->seed(CatalogSeeder::class);
        $this->admin = User::factory()->superAdmin()->create();
        $this->templates = app(ImportTemplates::class);
    }

    /**
     * $count different valid questions built from the template samples.
     *
     * @return list<array<string, mixed>>
     */
    private function questions(int $count, bool $withImages = false): array
    {
        $samples = $this->templates->samples();
        $out = [];
        for ($i = 0; $i < $count; $i++) {
            $q = $samples[$i % count($samples)];
            $q['question'] = "Question {$i}: ".$q['question'];
            if (! $withImages) {
                unset($q['image'], $q['equation']);
            }
            $out[] = $q;
        }

        return $out;
    }

    private function csvFile(array $questions): UploadedFile
    {
        return UploadedFile::fake()->createWithContent('questions.csv', $this->templates->csv($questions, false));
    }

    private function docxFile(array $questions): UploadedFile
    {
        return UploadedFile::fake()->createWithContent('questions.docx', $this->templates->docx($questions, false));
    }

    private function check(UploadedFile $file): array
    {
        return $this->actingAs($this->admin)->post('/api/v1/admin/questions/import/check', ['file' => $file], ['Accept' => 'application/json'])
            ->assertOk()->json('data');
    }

    private function import(UploadedFile $file, array $extra = []): TestResponse
    {
        return $this->actingAs($this->admin)->post('/api/v1/admin/questions/import', ['file' => $file] + $extra, ['Accept' => 'application/json']);
    }

    public function test_both_templates_download_and_import_as_they_are(): void
    {
        $csv = $this->actingAs($this->admin)->get('/api/v1/admin/questions/import/template/csv')->assertOk();
        $this->assertStringContainsString('Question_Bank_Import_Template.csv', $csv->headers->get('Content-Disposition'));
        $docx = $this->get('/api/v1/admin/questions/import/template/docx')->assertOk();
        $this->assertStringContainsString('Question_Bank_Import_Template.docx', $docx->headers->get('Content-Disposition'));
        $samples = count($this->templates->samples());
        $this->assertGreaterThanOrEqual(3, $samples);

        $csvReport = $this->check(UploadedFile::fake()->createWithContent('Question_Bank_Import_Template.csv', $csv->getContent()));
        $this->assertTrue($csvReport['ok'], json_encode($csvReport['errors']));
        $this->assertSame($samples, $csvReport['total']);
        $this->import(UploadedFile::fake()->createWithContent('Question_Bank_Import_Template.csv', $csv->getContent()))
            ->assertCreated()->assertJsonPath('data.imported', $samples);
        $this->assertNotNull(Question::query()->whereNotNull('text_hi')->first(), 'Hindi columns are imported');

        $docxReport = $this->check(UploadedFile::fake()->createWithContent('Question_Bank_Import_Template.docx', $docx->getContent()));
        $this->assertTrue($docxReport['ok'], json_encode($docxReport['errors']));
        $this->assertSame($samples, $docxReport['total']);
        $this->assertSame(1, $docxReport['summary']['images']);
        $this->import(UploadedFile::fake()->createWithContent('Question_Bank_Import_Template.docx', $docx->getContent()))
            ->assertCreated()->assertJsonPath('data.imported', $samples);
        $this->assertSame($samples * 2, Question::query()->count());
    }

    public function test_templates_list_the_catalog_and_can_be_for_one_course(): void
    {
        $class12 = SchoolClass::query()->where('level', 12)->firstOrFail();
        $physics = Subject::query()->where('class_id', $class12->id)->where('slug', 'physics')->with('topics')->firstOrFail();
        $neet = EntranceExam::query()->where('slug', 'neet')->firstOrFail();

        // Every course, subject and topic is listed (as # note rows the importer skips).
        $csv = $this->actingAs($this->admin)->get('/api/v1/admin/questions/import/template/csv')->assertOk()->getContent();
        $this->assertStringContainsString('# GUIDE', $csv);
        $this->assertStringContainsString($physics->topics->first()->name, $csv);
        $this->assertStringContainsString($neet->short_name, $csv);

        // One course: only its catalog, and the file name says which.
        $one = $this->get("/api/v1/admin/questions/import/template/docx?course=class:{$class12->id}")->assertOk();
        $this->assertStringContainsString('Question_Bank_Import_Template_Class_12.docx', $one->headers->get('Content-Disposition'));
        $zip = new \ZipArchive;
        $path = tempnam(sys_get_temp_dir(), 'tpl');
        file_put_contents($path, $one->getContent());
        $zip->open($path);
        $xml = $zip->getFromName('word/document.xml');
        $zip->close();
        @unlink($path);
        $this->assertStringContainsString(htmlspecialchars($physics->topics->last()->name, ENT_XML1 | ENT_QUOTES), $xml);
        $this->assertStringNotContainsString('>'.$neet->short_name.'<', $xml);
        $this->assertTrue($this->check(UploadedFile::fake()->createWithContent('t.docx', $one->getContent()))['ok']);

        $this->get('/api/v1/admin/questions/import/template/csv?course=class:999999')->assertNotFound();
        $this->getJson('/api/v1/admin/questions/import/template/csv?course=drop-table')->assertStatus(422);
    }

    public function test_a_csv_with_100_valid_questions_imports_all_of_them(): void
    {
        $file = $this->csvFile($this->questions(100));
        $report = $this->check($file);
        $this->assertTrue($report['ok']);
        $this->assertSame([100, 100, 0], [$report['total'], $report['valid'], $report['invalid']]);
        $this->assertSame(0, Question::query()->count(), 'checking saves nothing');

        $this->import($file, ['checksum' => $report['checksum'], 'status' => 'review'])->assertCreated()->assertJsonPath('data.imported', 100);
        $this->assertSame(100, Question::query()->where('status', 'review')->where('needs_review', true)->count());
        $q = Question::query()->where('text', 'like', 'Question 2:%')->with('options')->first();
        $this->assertStringContainsString('data-type="math"', $q->text_html);
        $this->assertSame('A', $q->options->firstWhere('is_correct', true)->label);
    }

    public function test_a_word_file_with_100_valid_questions_imports_all_of_them(): void
    {
        $report = $this->check($this->docxFile($this->questions(100)));
        $this->assertTrue($report['ok'], json_encode(array_slice($report['errors'], 0, 3)));
        $this->assertSame(100, $report['total']);

        $this->import($this->docxFile($this->questions(100)))->assertCreated()->assertJsonPath('data.imported', 100);
        $this->assertSame(100, Question::query()->where('status', 'draft')->count());
    }

    public function test_one_invalid_question_among_100_imports_nothing(): void
    {
        $questions = $this->questions(100);
        $questions[49]['answer'] = 'E';

        foreach ([$this->csvFile($questions), $this->docxFile($questions)] as $file) {
            $report = $this->check($file);
            $this->assertFalse($report['ok']);
            $this->assertSame([100, 99, 1], [$report['total'], $report['valid'], $report['invalid']]);
            $this->assertSame(50, $report['errors'][0]['question']);
            $this->assertSame($file->getClientOriginalExtension() === 'csv' ? 'Row 51' : 'Q50', $report['errors'][0]['location']);
            $this->assertSame('Correct answer', $report['errors'][0]['field']);
            $this->assertNotEmpty($report['errors'][0]['fix']);

            $this->import($file)->assertStatus(422)->assertJsonPath('code', 'import_invalid');
            $this->assertSame(0, Question::query()->count());
        }
    }

    public function test_multiple_correct_questions_import_with_every_correct_option(): void
    {
        $questions = $this->questions(2);
        $questions[0]['answer'] = 'AC';
        $questions[1]['answer'] = 'BCD';

        foreach ([$this->csvFile($questions), $this->docxFile($questions)] as $file) {
            $report = $this->check($file);
            $this->assertTrue($report['ok'], json_encode($report['errors']));
            $this->import($file)->assertCreated()->assertJsonPath('data.imported', 2);
        }

        $imported = Question::query()->with('options', 'type')->get();
        $this->assertCount(4, $imported);
        $this->assertTrue($imported->every(fn (Question $q) => $q->type->key === QuestionType::MULTIPLE));
        $this->assertEqualsCanonicalizing(['AC', 'BCD', 'AC', 'BCD'], $imported->map(fn (Question $q) => $q->correctLabels())->all());

        // One letter is not enough for a multiple-correct question.
        $questions[0]['answer'] = 'A';
        $rows = $this->templates->csv($questions, false);
        $rows = str_replace('single_correct_mcq', 'multiple_correct_mcq', $rows);
        $errors = $this->check(UploadedFile::fake()->createWithContent('q.csv', $rows))['errors'];
        $this->assertSame('Correct answer', $errors[0]['field']);
    }

    public function test_missing_options_and_invalid_answers_are_reported_with_fixes(): void
    {
        $questions = $this->questions(4);
        unset($questions[0]['options']['C']);
        $questions[1]['answer'] = 'A, C';
        $questions[2]['answer'] = '';
        $questions[3]['course'] = 'Class 99';

        $errors = collect($this->check($this->csvFile($questions))['errors']);
        $this->assertSame('Option C is missing.', $errors->firstWhere('question', 1)['message']);
        $this->assertStringContainsString('more than one answer', $errors->firstWhere('question', 2)['message']);
        $this->assertSame('The correct answer is missing.', $errors->firstWhere('question', 3)['message']);
        $this->assertStringContainsString('not a class or exam', $errors->firstWhere('question', 4)['message']);

        $docxErrors = collect($this->check($this->docxFile($questions))['errors']);
        $this->assertSame('Option C is missing.', $docxErrors->firstWhere('question', 1)['message']);
        $this->assertStringContainsString('"C)"', $docxErrors->firstWhere('question', 1)['fix']);
        $this->assertSame(0, Question::query()->count());
    }

    public function test_unsupported_and_damaged_files_are_rejected(): void
    {
        $xlsx = $this->check(UploadedFile::fake()->createWithContent('questions.xlsx', 'PK fake'));
        $this->assertFalse($xlsx['ok']);
        $this->assertStringContainsString('Unsupported file type', $xlsx['errors'][0]['message']);
        $this->assertStringContainsString('CSV', $xlsx['errors'][0]['fix']);

        $broken = $this->check(UploadedFile::fake()->createWithContent('questions.docx', 'not a zip file'));
        $this->assertFalse($broken['ok']);
        $this->assertSame('File', $broken['errors'][0]['field']);
        $this->assertNull($broken['errors'][0]['question']);

        $noHeader = $this->check(UploadedFile::fake()->createWithContent('questions.csv', "foo,bar\n1,2\n"));
        $this->assertStringContainsString('Missing columns', $noHeader['errors'][0]['message']);

        $this->import(UploadedFile::fake()->createWithContent('questions.docx', 'not a zip file'))->assertStatus(422);
        $this->assertSame(0, Question::query()->count());
    }

    public function test_word_pictures_and_equations_are_kept_in_place(): void
    {
        $questions = $this->questions(10, withImages: true);
        $report = $this->check($this->docxFile($questions));
        $this->assertTrue($report['ok'], json_encode($report['errors']));
        $this->assertSame(2, $report['summary']['images']);

        $this->import($this->docxFile($questions))->assertCreated()->assertJsonPath('data.imported', 10);
        $q = Question::query()->where('text', 'like', 'Question 0:%')->first();
        $this->assertMatchesRegularExpression('#<img[^>]+src="[^"]*/storage/questions/inline/[^"]+\.png"#', $q->text_html);
        $this->assertLessThan(strpos($q->text_html, '<img'), strpos($q->text_html, 'horizontal range'), 'the picture stays after the text it followed');
        $this->assertStringContainsString('\frac{', $q->explanation_html);
        $this->assertCount(2, Storage::disk('public')->files('questions/inline'));
    }

    public function test_a_failure_while_saving_rolls_back_everything_and_removes_pictures(): void
    {
        $real = new QuestionBankService;
        $saved = 0;
        $this->mock(QuestionBankService::class)->shouldReceive('save')->andReturnUsing(function (array $v) use (&$saved, $real) {
            if (++$saved === 5) {
                throw new RuntimeException('Database went away.');
            }

            return $real->save($v);
        });

        $this->import($this->docxFile($this->questions(10, withImages: true)))
            ->assertStatus(500)->assertJsonPath('code', 'import_failed');
        $this->assertSame(0, Question::query()->count());
        $this->assertSame([], Storage::disk('public')->files('questions/inline'));
    }

    public function test_a_changed_file_is_not_imported_and_only_importers_may_import(): void
    {
        $this->import($this->csvFile($this->questions(3)), ['checksum' => str_repeat('a', 64)])
            ->assertStatus(422)->assertJsonPath('code', 'import_changed');
        $this->assertSame(0, Question::query()->count());

        $this->actingAs(User::factory()->create())
            ->post('/api/v1/admin/questions/import/check', ['file' => $this->csvFile($this->questions(1))], ['Accept' => 'application/json'])
            ->assertForbidden();
    }
}
