<?php

namespace Database\Seeders\TopUp;

use Database\Seeders\TopUp\GenHelper as G;

/** Generators for English, English Core, English Language & Literature, and Logical Reasoning (37 pairs). */
final class EnglishReasoningGenerators
{
    /** @return array<string, callable(int): ?array> */
    public static function all(): array
    {
        $g = [];

        /* ========================================================= PRIMARY ENGLISH (1-5) */
        $g['English|Nouns (Common & Proper)'] = G::chain(
            G::fromTable([
                ['Mumbai', 'Proper noun', 'Common noun', 'Abstract noun', 'Collective noun'],
                ['teacher', 'Common noun', 'Proper noun', 'Collective noun', 'Pronoun'],
                ['Ganga', 'Proper noun', 'Common noun', 'Material noun', 'Verb'],
                ['school', 'Common noun', 'Proper noun', 'Collective noun', 'Adjective'],
                ['Aarav', 'Proper noun', 'Common noun', 'Collective noun', 'Adverb'],
                ['mountain', 'Common noun', 'Proper noun', 'Abstract noun', 'Conjunction'],
                ['Himalayas', 'Proper noun', 'Common noun', 'Abstract noun', 'Preposition'],
                ['river', 'Common noun', 'Proper noun', 'Material noun', 'Adjective'],
                ['Delhi', 'Proper noun', 'Common noun', 'Abstract noun', 'Collective noun'],
                ['apple', 'Common noun', 'Proper noun', 'Proper adjective', 'Verb'],
                ['Monday', 'Proper noun', 'Common noun', 'Verb', 'Adverb'],
                ['month', 'Common noun', 'Proper noun', 'Collective noun', 'Pronoun'],
                ['Diwali', 'Proper noun', 'Common noun', 'Adjective', 'Preposition'],
                ['festival', 'Common noun', 'Proper noun', 'Proper adjective', 'Adverb'],
                ['Taj Mahal', 'Proper noun', 'Common noun', 'Abstract noun', 'Pronoun'],
                ['city', 'Common noun', 'Proper noun', 'Abstract noun', 'Conjunction'],
                ['India', 'Proper noun', 'Common noun', 'Collective noun', 'Adjective'],
                ['country', 'Common noun', 'Proper noun', 'Abstract noun', 'Verb'],
                ['Sunday', 'Proper noun', 'Common noun', 'Adjective', 'Adverb'],
                ['book', 'Common noun', 'Proper noun', 'Abstract noun', 'Preposition'],
            ], 1, fn ($r) => "What kind of noun is the word \"{$r[0]}\"?", fn ($r) => "\"{$r[0]}\" is a {$r[1]} (".($r[1] === 'Proper noun' ? 'names a specific person, place or day and begins with a capital letter' : 'names a general person, place or thing').').', 'easy'),
            G::fromTable([
                ['The girl went to ___ with her family.', 'Jaipur', 'city', 'boy', 'park'],
                ['We saw a ___ swimming in the pond.', 'duck', 'Rohan', 'January', 'London'],
                ['My favourite day of the week is ___.', 'Friday', 'day', 'week', 'morning'],
                ['A ___ teaches students in the classroom.', 'teacher', 'Meera', 'Agra', 'March'],
                ['The longest river in India is the ___.', 'Ganga', 'river', 'water', 'stream'],
                ['We write with a ___ on paper.', 'pencil', 'Riya', 'Kolkata', 'Tuesday'],
                ['The capital of India is ___.', 'New Delhi', 'town', 'village', 'street'],
                ['A ___ barks at strangers.', 'dog', 'Tommy', 'December', 'Chennai'],
                ['The festival of lights is ___.', 'Diwali', 'holiday', 'lamp', 'night'],
                ['Children play swings in a ___.', 'park', 'Priya', 'Bhopal', 'Sunday'],
                ['The first month of the year is ___.', 'January', 'month', 'day', 'season'],
                ['She read a story from a ___.', 'book', 'Kabir', 'Patna', 'Wednesday'],
                ['The planet we live on is ___.', 'Earth', 'ball', 'ground', 'field'],
                ['A ___ flies high in the sky.', 'bird', 'Sita', 'Pune', 'August'],
                ['The Prime Minister lives in ___.', 'Delhi', 'house', 'road', 'room'],
                ['We buy vegetables from a ___.', 'market', 'Aman', 'Surat', 'May'],
                ['The tallest mountain range is the ___.', 'Himalayas', 'hill', 'stone', 'rock'],
                ['Milk is good for every ___.', 'child', 'Neha', 'Goa', 'June'],
                ['Our Independence Day is in ___.', 'August', 'month', 'flag', 'parade'],
                ['A ___ helps sick people get well.', 'doctor', 'Ananya', 'Jaipur', 'Friday'],
            ], 1, fn ($r) => "Choose the right noun to complete the sentence: {$r[0]}", fn ($r) => "\"{$r[1]}\" fits the meaning and noun rule in this sentence.", 'medium'),
            G::conceptBank('Common & Proper Nouns', [
                ['Proper Noun Capitalisation', 'Always starts with a capital letter regardless of where it appears in a sentence', 'Names of people, cities, days, months, festivals', 'easy'],
                ['Common Noun', 'General name shared by every person, place or thing of the same kind', 'Examples: boy, city, book, dog', 'easy'],
                ['Collective Noun', 'Names a group or collection treated as one unit (e.g., flock, herd, team)', 'Bunch of keys, pride of lions', 'medium'],
                ['Abstract Noun', 'Names a quality, feeling or idea you cannot touch (e.g., honesty, joy, bravery)', 'Happiness, kindness, wisdom', 'hard'],
                ['Material Noun', 'Names a substance or material from which things are made (gold, wood, cotton)', 'Used for raw materials', 'medium'],
                ['Countable Noun', 'Noun that has singular and plural forms and can be counted (one pen, two pens)', 'Takes a/an in singular', 'easy'],
            ])
        );

        $g['English|Pronouns & Articles (A, An, The)'] = G::chain(
            G::factList(array_map(fn ($r) => [$r[0], $r[1], $r[2], $r[3], $r[4], $r[5], $r[6]], [
                ['Choose the right article: I ate ___ apple for breakfast.', 'an', 'a', 'the', 'no article', '"Apple" starts with a vowel sound, so use "an".', 'easy'],
                ['Choose the right article: She bought ___ umbrella.', 'an', 'a', 'those', 'these', '"Umbrella" starts with a vowel sound, so use "an".', 'easy'],
                ['Choose the right article: ___ sun rises in the east.', 'The', 'A', 'An', 'These', '"The" is used for unique celestial bodies.', 'easy'],
                ['Choose the right article: He is ___ honest boy.', 'an', 'a', 'the', 'some', 'The "h" in "honest" is silent, giving a vowel sound → "an".', 'medium'],
                ['Choose the right article: She studies at ___ university.', 'a', 'an', 'those', 'any', '"University" begins with a consonant "yoo" sound → "a".', 'hard'],
                ['Choose the right article: Give me ___ pen on the table.', 'the', 'an', 'these', 'none', 'Specific pen already identified → "the".', 'easy'],
                ['Choose the right pronoun: Riya is my sister. ___ loves painting.', 'She', 'He', 'It', 'They', '"Riya" is singular female → "She".', 'easy'],
                ['Choose the right pronoun: Aarav and I are friends. ___ play together.', 'We', 'He', 'She', 'It', 'Speaker + another person → "We".', 'easy'],
                ['Choose the right pronoun: The puppy is cute. ___ is sleeping.', 'It', 'He', 'She', 'We', 'Animals/things commonly take "It".', 'easy'],
                ['Choose the right pronoun: My parents are kind. ___ help everyone.', 'They', 'He', 'She', 'It', 'Plural third person → "They".', 'easy'],
                ['Choose the right article: I saw ___ elephant at the zoo.', 'an', 'a', 'the', 'many', '"Elephant" starts with a vowel sound → "an".', 'easy'],
                ['Choose the right article: ___ Ganga is a sacred river.', 'The', 'A', 'An', 'No article', 'Use "The" before names of rivers.', 'medium'],
                ['Choose the right article: Wait for ___ hour.', 'an', 'a', 'these', 'few', 'Silent "h" in "hour" → vowel sound → "an".', 'medium'],
                ['Choose the right pronoun: This gift is for ___.', 'me', 'I', 'we', 'they', 'Object of preposition takes object pronoun "me".', 'medium'],
                ['Choose the right article: Look at ___ moon tonight!', 'the', 'a', 'an', 'those', 'Unique object → "the".', 'easy'],
                ['Choose the right article: He is ___ European tourist.', 'a', 'an', 'these', 'much', '"European" begins with a "yoo" consonant sound → "a".', 'hard'],
                ['Choose the right pronoun: The boys lost ___ cricket ball.', 'their', 'his', 'her', 'its', 'Plural possessive pronoun → "their".', 'medium'],
                ['Choose the right pronoun: Meera hurt ___ finger while cutting fruit.', 'her', 'his', 'their', 'our', 'Singular female possessive → "her".', 'easy'],
                ['Choose the right article: She plays ___ piano very well.', 'the', 'an', 'few', 'this', 'Musical instruments take "the" (the piano).', 'hard'],
                ['Choose the right article: I need ___ glass of water.', 'a', 'an', 'those', 'much', '"Glass" begins with a consonant sound → "a".', 'easy'],
            ])),
            G::conceptBank('Pronouns & Articles', [
                ['Article "a"', 'Used before singular countable nouns starting with a consonant sound', 'a cat, a uniform, a one-rupee coin', 'easy'],
                ['Article "an"', 'Used before singular countable nouns starting with a vowel sound (a, e, i, o, u)', 'an owl, an hour, an M.A.', 'easy'],
                ['Definite Article "the"', 'Used before specific nouns, rivers, oceans, holy books, superlatives and unique things', 'the Earth, the best, the Bible', 'medium'],
                ['Personal Pronouns (Subject)', 'I, we, you, he, she, it, they — replace the subject noun', 'He runs fast', 'easy'],
                ['Possessive Pronouns', 'mine, yours, his, hers, ours, theirs — show ownership without a following noun', 'This bag is mine', 'medium'],
                ['Reflexive Pronouns', 'myself, yourself, himself, herself, themselves — refer back to the subject', 'She made it herself', 'hard'],
                ['Demonstrative Pronouns', 'this, that (singular) and these, those (plural) point to specific nouns', 'These are fresh apples', 'easy'],
                ['Interrogative Pronouns', 'who, whom, whose, which, what — used to ask questions', 'Who is at the door?', 'easy'],
                ['Relative Pronouns', 'who, which, that, whose — join clauses and refer to an antecedent', 'The boy who won is my cousin', 'hard'],
                ['Object Pronouns', 'me, us, you, him, her, it, them — used after verbs or prepositions', 'Tell him the news', 'medium'],
                ['Zero Article Rule', 'No article before plural/uncountable nouns used in a general sense or proper names of cities', 'I love music; Delhi is huge', 'hard'],
            ])
        );

        $g['English|Action Verbs & Helping Verbs'] = G::chain(
            G::fromTable([
                ['She ___ to school every day.', 'goes', 'is', 'am', 'were'],
                ['They ___ playing football now.', 'are', 'is', 'am', 'was'],
                ['I ___ reading a storybook.', 'am', 'is', 'are', 'were'],
                ['The baby ___ loudly last night.', 'cried', 'am', 'is', 'are'],
                ['Birds ___ in the sky.', 'fly', 'am', 'was', 'is'],
                ['We ___ going to the museum tomorrow.', 'are', 'is', 'am', 'was'],
                ['He ___ his homework every evening.', 'does', 'do', 'am', 'are'],
                ['Yesterday, Ravi ___ a tall tree.', 'climbed', 'is', 'are', 'am'],
                ['The chef ___ delicious soup.', 'cooks', 'am', 'are', 'were'],
                ['My sister ___ finished her painting.', 'has', 'have', 'am', 'are'],
                ['You ___ always welcome here.', 'are', 'is', 'am', 'has'],
                ['The dogs ___ barking at the gate.', 'were', 'was', 'is', 'am'],
                ['She ___ a sweet song at the concert.', 'sang', 'is', 'am', 'are'],
                ['They ___ completed the science project.', 'have', 'has', 'is', 'am'],
                ['Aarav ___ fast to catch the bus.', 'ran', 'am', 'are', 'were'],
                ['Water ___ at 100°C.', 'boils', 'am', 'are', 'were'],
                ['I ___ already seen that movie.', 'have', 'has', 'is', 'are'],
                ['The sun ___ brightly in summer.', 'shines', 'am', 'are', 'were'],
                ['We ___ swim very well.', 'can', 'is', 'am', 'were'],
                ['It ___ raining heavily outside.', 'is', 'are', 'am', 'were'],
            ], 1, fn ($r) => "Choose the correct verb to fill the blank: {$r[0]}", fn ($r) => "\"{$r[1]}\" agrees with the subject and tense of the sentence.", 'easy'),
            G::conceptBank('Action & Helping Verbs', [
                ['Action Verb', 'Shows physical or mental activity performed by the subject (run, write, think)', 'Main verb of the sentence', 'easy'],
                ['Helping (Auxiliary) Verb', 'Helps the main verb express tense, voice or mood (is, am, are, was, were, has, have, do)', 'Placed before the main verb', 'easy'],
                ['Modal Helping Verbs', 'can, could, may, might, must, shall, should, will, would — express ability or necessity', 'Followed by base verb V1', 'medium'],
                ['Subject–Verb Agreement (is/are)', 'Singular subject takes "is/was/has"; plural subject takes "are/were/have"', 'She is / They are', 'easy'],
                ['Verb "am"', 'Used exclusively with the first-person singular pronoun "I" in present continuous', 'I am learning', 'easy'],
                ['Did + Base Verb Rule', 'After "did" or "didn’t", always use the base form V1, never V2', 'Did he go? (not "went")', 'hard'],
                ['Transitive Verb', 'An action verb that requires a direct object to complete its meaning', 'She kicked the ball', 'hard'],
                ['Intransitive Verb', 'An action verb that expresses complete sense without needing a direct object', 'The baby slept', 'hard'],
                ['Past Continuous Helping Verbs', 'was (singular) and were (plural) + verb-ing', 'They were cheering', 'medium'],
                ['Present Perfect Helping Verbs', 'has (he/she/it) and have (I/we/you/they) + past participle V3', 'She has arrived', 'medium'],
                ['Simple Present -s/-es Rule', 'Add -s or -es to base verb when subject is third-person singular (he, she, it)', 'He watches; they watch', 'medium'],
                ['Imperative Verb', 'Base form of verb used to give commands or requests', 'Open the window', 'medium'],
            ])
        );

        $g['English|Adjectives & Opposites'] = G::dualTable([
            ['tall', 'short', 'long', 'high', 'big'], ['happy', 'sad', 'glad', 'joyful', 'bright'],
            ['hot', 'cold', 'warm', 'sunny', 'dry'], ['fast', 'slow', 'quick', 'rapid', 'swift'],
            ['heavy', 'light', 'thick', 'hard', 'solid'], ['clean', 'dirty', 'pure', 'neat', 'tidy'],
            ['strong', 'weak', 'firm', 'tough', 'bold'], ['bright', 'dark', 'shiny', 'clear', 'vivid'],
            ['early', 'late', 'soon', 'first', 'quick'], ['young', 'old', 'new', 'fresh', 'tiny'],
            ['kind', 'cruel', 'sweet', 'gentle', 'nice'], ['rich', 'poor', 'wealthy', 'full', 'grand'],
            ['deep', 'shallow', 'wide', 'tall', 'high'], ['brave', 'cowardly', 'bold', 'fierce', 'proud'],
            ['hard', 'soft', 'stiff', 'rough', 'solid'], ['quiet', 'noisy', 'calm', 'still', 'mild'],
            ['empty', 'full', 'hollow', 'bare', 'blank'], ['sharp', 'blunt', 'keen', 'thin', 'fine'],
            ['thick', 'thin', 'wide', 'broad', 'stout'], ['cheap', 'expensive', 'free', 'low', 'small'],
            ['polite', 'rude', 'gentle', 'civil', 'sweet'], ['ancient', 'modern', 'old', 'aged', 'early'],
            ['wide', 'narrow', 'broad', 'huge', 'vast'], ['fresh', 'stale', 'new', 'crisp', 'green'],
            ['sweet', 'bitter', 'tasty', 'mild', 'soft'], ['smooth', 'rough', 'flat', 'even', 'soft'],
            ['wet', 'dry', 'damp', 'moist', 'cool'], ['near', 'far', 'close', 'next', 'here'],
            ['right', 'wrong', 'true', 'exact', 'good'], ['active', 'lazy', 'lively', 'busy', 'brisk'],
        ], fn ($r) => "What is the opposite (antonym) of the adjective \"{$r[0]}\"?", fn ($r) => "Which adjective is the exact opposite of \"{$r[1]}\"?", fn ($r) => "\"{$r[0]}\" and \"{$r[1]}\" are antonyms.", 'easy');

        $g['English|Prepositions of Place'] = G::mix(
            G::fromTable([
                ['The book is lying ___ the table.', 'on', 'between', 'into', 'from'],
                ['The cat is hiding ___ the bed.', 'under', 'above', 'along', 'until'],
                ['The apples are ___ the basket.', 'in', 'above', 'behind', 'past'],
                ['The lamp hangs ___ the dining table.', 'above', 'inside', 'under', 'between'],
                ['The dog sat ___ the two children.', 'between', 'in', 'onto', 'over'],
                ['The car is parked ___ the house.', 'in front of', 'under', 'inside', 'among'],
                ['She stood ___ the curtain so nobody saw her.', 'behind', 'above', 'across', 'upon'],
                ['The bird flew ___ the high wall.', 'over', 'inside', 'between', 'among'],
                ['My house is ___ the school and the park.', 'between', 'inside', 'under', 'over'],
                ['Please keep your shoes ___ the door.', 'near', 'inside', 'through', 'onto'],
                ['The river flows ___ the bridge.', 'under', 'above', 'into', 'among'],
                ['The teacher stood ___ the blackboard.', 'in front of', 'inside', 'under', 'among'],
                ['Our classroom is ___ the second floor.', 'on', 'under', 'between', 'into'],
                ['He lives ___ New Delhi.', 'in', 'on', 'between', 'under'],
                ['Wait for me ___ the bus stop.', 'at', 'under', 'between', 'into'],
                ['The boy jumped ___ the swimming pool.', 'into', 'between', 'under', 'behind'],
                ['The keys fell ___ the sofa cushions.', 'between', 'above', 'onto', 'across'],
                ['A bridge goes ___ the river.', 'across', 'inside', 'under', 'among'],
                ['The stars shine ___ us at night.', 'above', 'inside', 'between', 'under'],
                ['Divide the sweets ___ all the students.', 'among', 'between', 'under', 'into'],
            ], 1, fn ($r) => "Fill in the blank with the right preposition of place: {$r[0]}", fn ($r) => "\"{$r[1]}\" accurately shows the spatial position.", 'easy'),
            G::conceptBank('Prepositions of Place', [
                ['in', 'Indicates something enclosed inside a space or boundary (in a room, in a box, in India)', '3D enclosed space or large city/country', 'easy'],
                ['on', 'Indicates resting on a surface (on the desk, on the wall, on the floor)', 'Touching a surface', 'easy'],
                ['at', 'Indicates a specific exact point or address (at the door, at the station, at 10 MG Road)', 'Exact location', 'easy'],
                ['between vs among', '"Between" is for two items; "among" is for more than two items in a group', 'Between A and B / Among friends', 'medium'],
                ['above vs over', '"Above" means higher without touching; "over" can mean directly higher or covering/moving across', 'Plane flew over the hills', 'medium'],
                ['under vs below', '"Under" means directly beneath/covered by; "below" means at a lower level', 'Cat under chair; temperature below zero', 'hard'],
                ['into vs in', '"In" shows static position inside; "into" shows movement entering from outside', 'Walked into the room', 'medium'],
                ['beside vs besides', '"Beside" means next to (spatial position); "besides" means in addition to', 'Sat beside her friend', 'hard'],
            ])
        );

        $g['English|Simple Conjunctions (And, But, Or)'] = G::mix(
            G::fromTable([
                ['I like apples ___ bananas.', 'and', 'but', 'or', 'because'],
                ['She ran fast, ___ she missed the bus.', 'but', 'and', 'or', 'so'],
                ['Do you want tea ___ coffee?', 'or', 'and', 'but', 'because'],
                ['He is poor ___ honest.', 'but', 'and', 'or', 'so'],
                ['Riya opened her book ___ started reading.', 'and', 'but', 'or', 'although'],
                ['Hurry up, ___ we will be late.', 'or', 'and', 'but', 'since'],
                ['It was cloudy, ___ it did not rain.', 'but', 'and', 'or', 'because'],
                ['Bring a pen ___ a pencil to class.', 'and', 'but', 'although', 'unless'],
                ['We stayed indoors ___ it was raining.', 'because', 'or', 'but', 'yet'],
                ['He worked hard, ___ he won first prize.', 'so', 'but', 'or', 'although'],
                ['Is your bag red ___ blue?', 'or', 'and', 'but', 'because'],
                ['My brother plays cricket ___ football.', 'and', 'but', 'although', 'if'],
                ['The box looks small, ___ it is very heavy.', 'but', 'and', 'or', 'so'],
                ['Wash your hands ___ you eat dinner.', 'before', 'or', 'but', 'because'],
                ['You can take a train ___ a flight to Mumbai.', 'or', 'but', 'because', 'so'],
                ['Aarav fell down ___ did not cry.', 'but', 'and', 'or', 'because'],
                ['Wear a sweater ___ it is cold outside.', 'because', 'or', 'but', 'yet'],
                ['She smiled ___ waved goodbye.', 'and', 'but', 'or', 'unless'],
                ['Study well ___ you want good marks.', 'if', 'but', 'or', 'yet'],
                ['Wait here ___ I return.', 'until', 'but', 'or', 'because'],
            ], 1, fn ($r) => "Choose the best conjunction to join the sentence: {$r[0]}", fn ($r) => "\"{$r[1]}\" expresses the exact relationship between the two ideas.", 'easy'),
            G::conceptBank('Conjunctions', [
                ['and', 'Joins two similar words or ideas together (addition)', 'Bread and butter', 'easy'],
                ['but', 'Connects two contrasting or opposite ideas', 'Small but strong', 'easy'],
                ['or', 'Presents a choice or alternative between options', 'Tea or juice?', 'easy'],
                ['because', 'Explains the reason or cause for an action', 'Happy because I won', 'medium'],
                ['so', 'Shows the result or effect of an earlier clause', 'It rained, so we stayed in', 'medium'],
                ['although', 'Introduces a surprising contrast at the start or middle of a sentence', 'Although tired, he kept going', 'hard'],
                ['before & after', 'Time conjunctions ordering two events sequentially in a sentence', 'Wash hands before you eat', 'easy'],
                ['until & unless', '"Until" sets a time boundary; "unless" sets a negative condition ("if not")', 'Stay until sunset; pass unless careless', 'hard'],
            ])
        );

        $g['English|Sight Words & Rhyming Words'] = G::dualTable([
            ['cat', 'bat', 'dog', 'pen', 'cup'], ['sun', 'fun', 'moon', 'star', 'sky'],
            ['book', 'look', 'read', 'page', 'pen'], ['tree', 'free', 'leaf', 'wood', 'bark'],
            ['ball', 'tall', 'bat', 'kick', 'goal'], ['rain', 'train', 'cloud', 'wet', 'drop'],
            ['night', 'light', 'dark', 'moon', 'sleep'], ['cake', 'make', 'sweet', 'eat', 'bake-off'],
            ['play', 'day', 'toy', 'game', 'run'], ['boat', 'coat', 'sea', 'oar', 'ship'],
            ['ring', 'sing', 'gold', 'hand', 'bell'], ['star', 'car', 'moon', 'sky', 'far-off'],
            ['bed', 'red', 'sleep', 'soft', 'rug'], ['fish', 'dish', 'pond', 'swim', 'fin'],
            ['king', 'wing', 'crown', 'palace', 'throne'], ['cold', 'gold', 'ice', 'snow', 'wind'],
            ['mouse', 'house', 'cheese', 'tail', 'cat'], ['moon', 'spoon', 'sky', 'night', 'glow'],
            ['bell', 'well', 'ring', 'sound', 'loud'], ['kite', 'bite', 'wind', 'fly', 'string'],
            ['hat', 'mat', 'head', 'cap', 'wear'], ['blue', 'shoe', 'sky', 'sea', 'pen'],
            ['duck', 'luck', 'pond', 'swim', 'bird'], ['door', 'floor', 'open', 'wall', 'lock'],
            ['rose', 'nose', 'flower', 'red', 'thorn'], ['bear', 'pear', 'wolf', 'cub', 'paw'],
            ['hill', 'mill', 'rock', 'peak', 'top'], ['seed', 'feed', 'plant', 'soil', 'root'],
            ['goat', 'mop-coat', 'milk', 'horn', 'farm'], ['bake', 'lake', 'oven', 'bread', 'pan'],
        ], fn ($r) => "Which word rhymes with \"{$r[0]}\"?", fn ($r) => "Select a word that rhymes with \"{$r[1]}\":", fn ($r) => "\"{$r[0]}\" and \"{$r[1]}\" share the same ending sound.", 'easy');

        $g['English|Singular & Plural Nouns'] = G::fromTable([
            ['child', 'children', 'childs', 'childes', 'childrens'],
            ['tooth', 'teeth', 'tooths', 'toothes', 'teethes'],
            ['foot', 'feet', 'foots', 'feets', 'footes'],
            ['mouse', 'mice', 'mouses', 'mices', 'mouse'],
            ['leaf', 'leaves', 'leafs', 'leaveses', 'leavs'],
            ['knife', 'knives', 'knifes', 'knifeses', 'knivs'],
            ['box', 'boxes', 'boxs', 'boxies', 'boxen'],
            ['bus', 'buses', 'buss', 'busses', 'busies'],
            ['baby', 'babies', 'babys', 'babyes', 'babi'],
            ['city', 'cities', 'citys', 'cityes', 'citis'],
            ['man', 'men', 'mans', 'mens', 'manes'],
            ['woman', 'women', 'womans', 'womens', 'womanes'],
            ['ox', 'oxen', 'oxes', 'oxs', 'oxies'],
            ['sheep', 'sheep', 'sheeps', 'sheepes', 'sheepies'],
            ['deer', 'deer', 'deers', 'deeres', 'deeries'],
            ['tomato', 'tomatoes', 'tomatos', 'tomatoies', 'tomatoss'],
            ['potato', 'potatoes', 'potatos', 'potatoies', 'potatoss'],
            ['story', 'stories', 'storys', 'storyes', 'storeis'],
            ['wolf', 'wolves', 'wolfs', 'wolfes', 'wolvs'],
            ['goose', 'geese', 'gooses', 'goosies', 'geeses'],
            ['bench', 'benches', 'benchs', 'benchies', 'benchen'],
            ['brush', 'brushes', 'brushs', 'brushies', 'brushen'],
            ['shelf', 'shelves', 'shelfs', 'shelfes', 'shelvs'],
            ['lady', 'ladies', 'ladys', 'ladyes', 'ladeis'],
            ['toy', 'toys', 'toies', 'toyes', 'toyses'],
            ['key', 'keys', 'keies', 'keyes', 'keyses'],
            ['match', 'matches', 'matchs', 'matchies', 'matchen'],
            ['loaf', 'loaves', 'loafs', 'loafes', 'loavs'],
            ['person', 'people', 'persons', 'peoples', 'persones'],
            ['cactus', 'cacti', 'cactuses', 'cactuss', 'cacties'],
            ['hero', 'heroes', 'heros', 'heroies', 'heroses'],
            ['echo', 'echoes', 'echos', 'echoies', 'echoses'],
            ['wife', 'wives', 'wifes', 'wifies', 'wiveses'],
            ['life', 'lives', 'lifes', 'livs', 'lifeses'],
            ['half', 'halves', 'halfs', 'halfes', 'halvs'],
            ['calf', 'calves', 'calfs', 'calfes', 'calvs'],
            ['thief', 'thieves', 'thiefs', 'thiefes', 'thievs'],
            ['family', 'families', 'familys', 'familyes', 'famileis'],
            ['country', 'countries', 'countrys', 'countryes', 'countreis'],
            ['library', 'libraries', 'librarys', 'libraryes', 'librareis'],
            ['diary', 'diaries', 'diarys', 'diaryes', 'diareis'],
            ['mango', 'mangoes', 'mangos', 'mangoies', 'mangoss'],
            ['mosquito', 'mosquitoes', 'mosquitos', 'mosquitoies', 'mosquitoss'],
            ['fox', 'foxes', 'foxs', 'foxies', 'foxen'],
            ['glass', 'glasses', 'glasss', 'glassies', 'glassen'],
            ['dish', 'dishes', 'dishs', 'dishies', 'dishen'],
            ['watch', 'watches', 'watchs', 'watchies', 'watchen'],
            ['church', 'churches', 'churchs', 'churchies', 'churchen'],
            ['fly', 'flies', 'flys', 'flyes', 'fleis'],
            ['monkey', 'monkeys', 'monkies', 'monkeyes', 'monkeyen'],
            ['valley', 'valleys', 'vallies', 'valleyes', 'valleyen'],
            ['boy', 'boys', 'boies', 'boyes', 'boysen'],
        ], 1, fn ($r) => "What is the correct plural form of \"{$r[0]}\"?", fn ($r) => "The plural of \"{$r[0]}\" is \"{$r[1]}\".", 'easy');

        $g['English|Short Story Reading Comprehension'] = G::chain(
            G::factList(array_map(fn ($r) => [$r[0], $r[1], $r[2], $r[3], $r[4], $r[5], $r[6]], [
                ['Read: "Mina found a lost puppy shivering in the rain. She wrapped it in a towel and gave it warm milk." Why did Mina give the puppy warm milk?', 'To help the cold puppy feel warm and cared for', 'Because the puppy was angry', 'To make it bark loudly', 'Because it wanted to swim', 'The passage describes caring for a shivering puppy.', 'easy'],
                ['Read: "A thirsty crow dropped pebbles one by one into a pitcher until the water rose high enough to drink." What quality did the crow show?', 'Cleverness and patience', 'Laziness', 'Fear of water', 'Forgetfulness', 'Using pebbles to raise water shows cleverness and patience.', 'easy'],
                ['Read: "The hare napped under a tree while the steady tortoise kept walking and crossed the finish line first." What is the moral?', 'Slow and steady wins the race', 'Sleep as much as you can', 'Never run fast', 'Tortoises can fly', 'Steady effort beats overconfidence.', 'easy'],
                ['Read: "Every morning, Kabir waters the marigold plants before catching his school bus." When does Kabir water the plants?', 'In the morning', 'At midnight', 'In the afternoon', 'Late at night', 'The passage clearly says "Every morning".', 'easy'],
                ['Read: "An ant stored grains all summer while a grasshopper sang. In winter, the ant had plenty to eat." Why did the ant have food in winter?', 'It worked hard and planned ahead in summer', 'It stole from the grasshopper', 'It bought food online', 'Winter grew grains for it', 'The ant stored grains during summer.', 'easy'],
                ['Read: "Rohan forgot his umbrella, so he shared Ananya’s umbrella on the walk home." How did Ananya help Rohan?', 'She shared her umbrella with him', 'She gave him her shoes', 'She ran away', 'She bought him a raincoat', 'Ananya shared her umbrella.', 'easy'],
                ['Read: "After reading five books in a month, Tara won the Best Reader badge at assembly." Why did Tara win the badge?', 'She read five books in a month', 'She sang a song', 'She won a race', 'She drew a map', 'She read five books in a month.', 'easy'],
                ['Read: "A tiny mouse chewed through the hunter’s net to set the mighty lion free." How did the mouse save the lion?', 'By biting through the ropes of the net', 'By chasing the hunter away with a roar', 'By digging a tunnel', 'By hiding the lion', 'The mouse chewed through the net.', 'medium'],
                ['Read: "Even though the puzzle was hard, Dev kept trying different pieces until the picture was complete." Which word best describes Dev?', 'Persevering', 'Careless', 'Impatient', 'Quitting easily', 'Not giving up on a hard task is perseverance.', 'medium'],
                ['Read: "Bees buzz from flower to flower collecting sweet nectar to make golden honey in their hives." What do bees use nectar for?', 'To make honey', 'To paint flowers', 'To build nests from mud', 'To water trees', 'Bees turn nectar into honey.', 'easy'],
                ['Read: "Meera noticed a tap dripping in the school washroom and immediately turned it tightly off." What habit does Meera demonstrate?', 'Saving water and being responsible', 'Wasting drinking water', 'Avoiding cleanliness', 'Breaking school taps', 'Turning off a dripping tap saves water.', 'easy'],
                ['Read: "Though Sohan’s kite tore slightly, he mended it with paper tape and watched it soar again." What helped Sohan fly his kite again?', 'Repairing it instead of throwing it away', 'Buying five new kites', 'Waiting for snow', 'Cutting the string', 'Mending the kite let him fly it again.', 'medium'],
                ['Read: "Old Banyan Tree gave cool shade to travellers and homes to sparrows." Why was the tree helpful?', 'It sheltered birds and gave shade to travellers', 'It blocked the highway', 'It dropped heavy rocks', 'It scared sparrows away', 'The passage states it gave shade and homes.', 'easy'],
                ['Read: "Maya noticed her little brother could not reach the top shelf, so she passed him his storybook." How did Maya show kindness?', 'By helping her brother reach his book', 'By hiding the storybook', 'By climbing a tree', 'By tearing the pages', 'She handed him the book he could not reach.', 'easy'],
                ['Read: "When the power went out, Dad lit a candle and told funny childhood stories until the lights came back." How did Dad make the blackout enjoyable?', 'He told amusing stories by candlelight', 'He shouted in the dark', 'He went straight to work', 'He broke the lamp', 'Dad kept everyone cheerful with stories.', 'easy'],
                ['Read: "Every Sunday morning, Ravi and his neighbours sweep the lane and sort plastic bottles for recycling." Why do they sort plastic bottles?', 'For recycling and keeping the street clean', 'To litter the park', 'To burn trash inside houses', 'To hide them under rocks', 'They sort bottles for recycling.', 'medium'],
                ['Read: "Squirrels bury acorns in autumn so they have food buried safely under winter snow." Why do squirrels bury acorns?', 'To save food for winter', 'To grow loud music', 'Because acorns are heavy stones', 'To tease birds', 'Buried acorns act as winter food reserves.', 'easy'],
                ['Read: "Seeing an elderly man standing on a crowded bus, Arjun quickly offered his seat." Which word describes Arjun?', 'Respectful and considerate', 'Selfish', 'Rude', 'Careless', 'Offering a seat to an elder shows respect.', 'easy'],
                ['Read: "Before planting tomato seeds, Grandpa loosened the soil and mixed in rich compost." Why did Grandpa add compost?', 'To nourish the soil for healthy plants', 'To freeze the garden', 'To stop seeds from sprouting', 'To attract beetles only', 'Compost adds nutrients to soil.', 'medium'],
                ['Read: "Even after losing the first badminton match, Tanya practised her serve every evening and won the next tournament." What helped Tanya improve?', 'Consistent daily practice after a setback', 'Giving up badminton', 'Blaming her racket', 'Sleeping all evening', 'Daily practice after losing led to improvement.', 'medium'],
                ['Read: "A lighthouse flashes bright beams across foggy waves so ships steer safely past hidden rocks." What is a lighthouse’s main job?', 'Guiding ships away from dangerous rocks', 'Catching whales in nets', 'Measuring rainfall', 'Cooling ocean water', 'Lighthouses warn ships of rocks in fog or dark.', 'medium'],
                ['Read: "Neha packed extra fruit in her tiffin because her friend Vikram had forgotten his lunch box." Why did Neha pack extra fruit?', 'To share lunch with Vikram', 'To throw food away', 'To feed stray lions at school', 'Because she disliked apples', 'Neha shared with her friend who forgot lunch.', 'easy'],
                ['Read: "A camel’s broad padded feet keep it from sinking into soft desert sand." How do broad feet help a camel?', 'They prevent the camel from sinking in loose sand', 'They help it swim across oceans', 'They let it climb glass walls', 'They make loud music', 'Wide feet spread weight over soft sand.', 'medium'],
                ['Read: "When strong winds blew the dry leaves everywhere, two friends gathered them into compost pits instead of burning them." Why is composting better than burning leaves?', 'It turns leaves into manure without polluting the air', 'It creates thick black smoke', 'It wastes garden space', 'It dries up rivers', 'Composting avoids smoke and enriches soil.', 'hard'],
                ['Read: "Leo checked every spelling twice before handing in his essay, catching three small mistakes." What lesson does Leo’s habit teach?', 'Proofreading improves the quality of your work', 'Rushing finishes tests faster', 'Dictionaries are useless', 'Mistakes never matter', 'Checking work catches errors before submission.', 'medium'],
                ['Read: "During the monsoon, frogs croak loudly near rain puddles looking for shelter under broad leaves." When are frogs most active in the passage?', 'During the rainy monsoon season', 'In mid-winter frost', 'Inside dry deserts', 'Only on snowy peaks', 'The passage opens with "During the monsoon".', 'easy'],
                ['Read: "By switching off fans and lights before leaving a room, students cut the school’s electricity bill by a fifth." What happened because students switched off unused lights?', 'The school saved electricity and money', 'Classrooms stayed dark during lessons', 'Fans spun faster', 'Water bills doubled', 'Turning off unused appliances reduced electricity use.', 'medium'],
                ['Read: "Though both sisters wanted the last slice of mango, Diya cut it evenly so they could enjoy it together." What quality did Diya show?', 'Fairness and sharing', 'Greed', 'Anger', 'Impatience', 'Cutting it evenly shows fairness.', 'easy'],
                ['Read: "Earthworms tunnel underground, letting air and rainwater reach deep plant roots easily." How do earthworms help farmers?', 'They aerate soil and help water reach roots', 'They eat all ripe mangoes', 'They harden clay into stone', 'They block sunlight', 'Tunnels let air and water reach roots.', 'medium'],
                ['Read: "If a story mentions dark clouds, thunder and children dashing indoors with laundry, what is most likely about to happen?', 'A heavy rainstorm is about to start', 'A heatwave is beginning', 'Winter snow is melting', 'Sunset has already finished', 'Dark clouds and thunder signal incoming rain.', 'hard'],
                ['Read: "Reading at least twenty minutes daily expands vocabulary and builds strong imagination over time." What is one benefit of daily reading mentioned here?', 'Stronger imagination and wider vocabulary', 'Forgetting spelling rules', 'Spending less time sleeping', 'Drawing straight lines', 'Daily reading improves vocabulary and imagination.', 'easy'],
                ['Read: "In a fable, animals talk and act like humans to make a moral lesson memorable." What distinguishes a fable from a news report?', 'Talking animals conveying a moral lesson', 'Daily weather charts', 'Real election dates', 'Train timetables', 'Fables use personified animals to teach morals.', 'hard'],
            ])),
            G::conceptBank('Reading Comprehension Skills', [
                ['Main Idea', 'The central point or overall message that a short story or paragraph communicates', 'What the whole passage is mostly about', 'easy'],
                ['Supporting Detail', 'Specific facts, actions or reasons in the text that back up the main idea', 'Who, what, when, where details', 'easy'],
                ['Moral of a Story', 'The life lesson or value the reader learns from the characters’ actions', 'Common in fables and stories', 'medium'],
                ['Inference', 'Using clues from the passage plus common sense to understand something unstated', 'Reading between the lines', 'hard'],
                ['Character Trait', 'A word describing how a character behaves (kind, brave, honest, greedy)', 'Shown through actions and dialogue', 'easy'],
                ['Sequence of Events', 'The chronological order in which things happen: beginning, middle and end', 'First, next, then, finally', 'easy'],
                ['Setting', 'The time and place where a story happens', 'For example: a forest at dawn', 'easy'],
                ['Cause and Effect', 'Why something happened (cause) and what happened as a result (effect)', 'Because → so', 'medium'],
                ['Context Clues', 'Surrounding words in a sentence that help you guess the meaning of an unfamiliar word', 'Helps vocabulary without a dictionary', 'hard'],
                ['Fact vs Opinion', 'A fact can be proven true; an opinion is someone’s belief or feeling', '"Earth orbits the Sun" vs "Summer is best"', 'medium'],
            ])
        );

        /* ========================================================= SECONDARY & SENIOR ENGLISH */
        $grammarTransforms = G::mix(
            G::factList(array_map(fn ($r) => [$r[0], $r[1], $r[2], $r[3], $r[4], $r[5], $r[6]], [
                ['Change to Passive Voice: "Riya wrote a letter."', 'A letter was written by Riya.', 'A letter is written by Riya.', 'A letter was wrote by Riya.', 'Riya was writing a letter.', 'Simple past active → was/were + V3.', 'easy'],
                ['Change to Passive Voice: "The chef cooks the meal."', 'The meal is cooked by the chef.', 'The meal was cooked by the chef.', 'The meal is cooking by the chef.', 'The chef is cooked the meal.', 'Simple present active → is/am/are + V3.', 'easy'],
                ['Change to Passive Voice: "They are building a bridge."', 'A bridge is being built by them.', 'A bridge was being built by them.', 'A bridge has been built by them.', 'A bridge is built by them.', 'Present continuous passive → is/are + being + V3.', 'medium'],
                ['Change to Passive Voice: "Someone has stolen my watch."', 'My watch has been stolen.', 'My watch was stolen.', 'My watch is being stolen.', 'My watch had been stolen.', 'Present perfect passive → has/have + been + V3.', 'medium'],
                ['Change to Passive Voice: "Close the window."', 'Let the window be closed.', 'The window was closed.', 'You closed the window.', 'Let the window closed.', 'Imperative passive uses "Let + object + be + V3".', 'hard'],
                ['Change to Indirect Speech: He said, "I am tired."', 'He said that he was tired.', 'He said that I am tired.', 'He says that he was tired.', 'He said that he is tired.', 'Present simple shifts back to past simple in reported speech.', 'easy'],
                ['Change to Indirect Speech: She said to me, "Do you like music?"', 'She asked me if I liked music.', 'She told me that I liked music.', 'She asked me do I like music.', 'She asked me if I like music.', 'Yes/no question uses asked + if/whether + statement word order.', 'medium'],
                ['Change to Indirect Speech: The teacher said, "The Earth revolves around the Sun."', 'The teacher said that the Earth revolves around the Sun.', 'The teacher said that the Earth revolved around the Sun.', 'The teacher asked if the Earth revolved.', 'The teacher told the Earth revolving.', 'Universal truths retain simple present tense in reported speech.', 'hard'],
                ['Change to Indirect Speech: He said, "I will finish it tomorrow."', 'He said that he would finish it the next day.', 'He said that he will finish it tomorrow.', 'He said that I would finish it the next day.', 'He said that he would finished it.', '"will" → "would" and "tomorrow" → "the next day".', 'medium'],
                ['Choose correct Subject–Verb Agreement: "Neither Ravi nor his friends ___ coming."', 'are', 'is', 'was', 'has', 'With "neither…nor", verb agrees with the nearer subject ("friends" → plural).', 'medium'],
                ['Choose correct Subject–Verb Agreement: "Each of the students ___ given a certificate."', 'was', 'were', 'are', 'have', '"Each" is singular and always takes a singular verb.', 'easy'],
                ['Choose correct Subject–Verb Agreement: "Bread and butter ___ his favourite breakfast."', 'is', 'are', 'were', 'have', 'Two nouns forming one combined food item take a singular verb.', 'hard'],
                ['Choose correct Subject–Verb Agreement: "The jury ___ divided in their opinions."', 'were', 'was', 'is', 'has', 'When members of a collective noun act individually, use a plural verb.', 'hard'],
                ['Choose correct tense: "By the time we arrived, the train ___ already ___."', 'had, left', 'has, left', 'was, leaving', 'will, leave', 'Earlier of two past actions takes Past Perfect (had + V3).', 'medium'],
                ['Choose correct modal: "You ___ wear a seatbelt while driving." (strong obligation)', 'must', 'might', 'could', 'would', '"Must" expresses mandatory rule/strong obligation.', 'easy'],
                ['Choose correct determiner: "There is ___ water left in the bottle." (hardly any)', 'little', 'a few', 'many', 'few', '"Water" is uncountable; "little" means hardly any.', 'medium'],
                ['Identify the error: "One of my friend live in Mumbai."', '"friend live" should be "friends lives"', '"One of" should be "Many of"', '"in" should be "at"', 'No error', '"One of + plural noun + singular verb".', 'hard'],
                ['Reorder to form a valid sentence: (P) every morning (Q) walks (R) in the park (S) my grandfather', 'S Q R P', 'P Q R S', 'Q R S P', 'S P Q R', '"My grandfather walks in the park every morning."', 'easy'],
            ])),
            G::conceptBank('English Grammar & Syntax', [
                ['Active to Passive Rule', 'Object of active verb becomes subject of passive verb + "be" form + V3 (past participle)', 'Intransitive verbs have no passive form', 'easy'],
                ['Reported Speech Backshift', 'Direct simple present → simple past; present continuous → past continuous; simple past → past perfect', 'Triggered when reporting verb is in past', 'medium'],
                ['Reported Time Expressions', 'now → then, today → that day, yesterday → the previous day, here → there', 'Must shift with past reporting verb', 'medium'],
                ['"Much" vs "Many"', '"Much" precedes uncountable nouns; "many" precedes plural countable nouns', 'much sugar / many books', 'easy'],
                ['"Few" vs "A few"', '"Few" means hardly any (negative sense); "a few" means a small positive number', 'Countable plural nouns', 'hard'],
                ['"Since" vs "For"', '"Since" marks a starting point in time (since 2020); "for" marks a duration (for 3 years)', 'Used with perfect continuous tenses', 'medium'],
                ['Present Perfect Formula', 'has / have + past participle (V3)', 'Action connected to the present', 'easy'],
                ['Past Perfect Formula', 'had + past participle (V3)', 'Earlier of two past events', 'easy'],
                ['Conditional Type 2', 'If + simple past, … would + V1 (hypothetical/unreal present)', 'If I were you, I would go', 'hard'],
                ['Conditional Type 3', 'If + past perfect (had + V3), … would have + V3 (unreal past)', 'Impossible past condition', 'hard'],
                ['Either / Neither Rule', 'Indefinite pronouns "each, everyone, either, neither" always take singular verbs', 'Neither of the answers is correct', 'medium'],
                ['No Sooner … Than', 'Correct correlative pair is "No sooner … than" (never "when")', 'No sooner had he left than it rained', 'hard'],
            ])
        );

        $vocabIdioms = G::fromTable([
            ['Abundant', 'Plentiful', 'Scarce', 'Tiny', 'Rare'],
            ['Benevolent', 'Kind and generous', 'Cruel', 'Selfish', 'Hostile'],
            ['Candid', 'Frank and honest', 'Deceitful', 'Shy', 'Vague'],
            ['Diligent', 'Hard-working and careful', 'Lazy', 'Reckless', 'Idle'],
            ['Ephemeral', 'Short-lived / temporary', 'Eternal', 'Permanent', 'Lasting'],
            ['Frugal', 'Economical / thrifty', 'Extravagant', 'Wasteful', 'Lavish'],
            ['Gregarious', 'Sociable and outgoing', 'Reclusive', 'Shy', 'Silent'],
            ['Meticulous', 'Showing extreme attention to detail', 'Sloppy', 'Careless', 'Hasty'],
            ['Pragmatic', 'Practical and realistic', 'Impractical', 'Fanciful', 'Idealistic'],
            ['Resilient', 'Able to recover quickly from setbacks', 'Fragile', 'Brittle', 'Weak'],
            ['Break the ice', 'Start a friendly conversation in a tense situation', 'Freeze water', 'End a friendship', 'Slip on snow'],
            ['Once in a blue moon', 'Very rarely', 'Every night', 'Always', 'Twice a week'],
            ['Piece of cake', 'Something very easy to do', 'A bakery dish', 'A tough problem', 'An expensive gift'],
            ['Spill the beans', 'Reveal a secret accidentally', 'Cook dinner', 'Drop groceries', 'Plant seeds'],
            ['Hit the nail on the head', 'Say or do the exact right thing', 'Make a mistake', 'Hurt your finger', 'Build a wall'],
            ['A blessing in disguise', 'Something bad at first that turns out good', 'A hidden curse', 'A costume party', 'A rainy day'],
            ['Under the weather', 'Feeling slightly sick or unwell', 'Standing in rain', 'Looking at clouds', 'Very energetic'],
            ['Burn the midnight oil', 'Work or study late into the night', 'Waste electricity', 'Start a campfire', 'Sleep early'],
            ['One who knows everything', 'Omniscient', 'Omnipotent', 'Illiterate', 'Agnostic'],
            ['A person who loves books', 'Bibliophile', 'Philanthropist', 'Misogynist', 'Pessimist'],
            ['Remedies for all diseases', 'Panacea', 'Placebo', 'Antidote', 'Pathogen'],
            ['One who looks at the bright side', 'Optimist', 'Pessimist', 'Cynic', 'Sceptic'],
            ['Handwriting that cannot be read', 'Illegible', 'Inaudible', 'Invisible', 'Indelible'],
            ['A speech delivered without prior preparation', 'Extempore', 'Monologue', 'Epilogue', 'Soliloquy'],
            ['Calm and peaceful', 'Serene', 'Turbulent', 'Chaotic', 'Fierce'],
            ['Make something worse', 'Aggravate', 'Alleviate', 'Mitigate', 'Pacify'],
            ['Fear of closed spaces', 'Claustrophobia', 'Acrophobia', 'Hydrophobia', 'Xenophobia'],
            ['Opposite of "Optimistic"', 'Pessimistic', 'Hopeful', 'Cheerful', 'Confident'],
            ['Opposite of "Transparent"', 'Opaque', 'Clear', 'Lucid', 'Glassy'],
            ['Opposite of "Harmony"', 'Discord', 'Peace', 'Unity', 'Agreement'],
            ['Ubiquitous', 'Present everywhere at once', 'Rare', 'Hidden', 'Ancient'],
            ['Altruistic', 'Unselfishly concerned for others’ welfare', 'Selfish', 'Greedy', 'Envious'],
            ['Ambiguous', 'Open to more than one interpretation', 'Crystal clear', 'Definite', 'Unambiguous'],
            ['Audacious', 'Willing to take bold risks', 'Timid', 'Cowardly', 'Shy'],
            ['Eloquent', 'Fluent and persuasive in speaking or writing', 'Inarticulate', 'Mumbling', 'Silent'],
            ['Inevitable', 'Certain to happen; unavoidable', 'Preventable', 'Uncertain', 'Unlikely'],
            ['Lethargic', 'Sluggish and lacking energy', 'Energetic', 'Vigorous', 'Brisk'],
            ['Magnanimous', 'Generous and forgiving toward a rival', 'Vindictive', 'Petty', 'Mean'],
            ['Obsolete', 'No longer produced or used; out of date', 'Modern', 'Current', 'Latest'],
            ['Transient', 'Lasting only for a short time', 'Eternal', 'Enduring', 'Perpetual'],
            ['At the eleventh hour', 'At the very last possible moment', 'Early in the morning', 'Midday', 'After the deadline'],
            ['Bite the bullet', 'Face a difficult situation bravely', 'Avoid trouble', 'Eat metal', 'Speak softly'],
            ['Cost an arm and a leg', 'Be very expensive', 'Be free of cost', 'Cause an injury', 'Save money'],
            ['Cry over spilt milk', 'Regret something that cannot be undone', 'Clean the kitchen', 'Celebrate success', 'Drink cold milk'],
            ['Hit the sack', 'Go to bed to sleep', 'Punch a bag', 'Go shopping', 'Start exercising'],
            ['Let the cat out of the bag', 'Reveal a secret unintentionally', 'Adopt a pet', 'Pack luggage', 'Hide truth'],
            ['One who walks in sleep', 'Somnambulist', 'Insomniac', 'Pedestrian', 'Acrobat'],
            ['A person who speaks many languages', 'Polyglot', 'Monolingual', 'Orator', 'Critic'],
            ['Fear of heights', 'Acrophobia', 'Hydrophobia', 'Claustrophobia', 'Agoraphobia'],
            ['Study of ancient things and fossils', 'Archaeology', 'Ornithology', 'Entomology', 'Astrology'],
            ['Government by the people', 'Democracy', 'Autocracy', 'Oligarchy', 'Monarchy'],
            ['A life history written by oneself', 'Autobiography', 'Biography', 'Chronicle', 'Anthology'],
            ['Incapable of being corrected', 'Incorrigible', 'Infallible', 'Illegible', 'Indelible'],
            ['Opposite of "Frugal"', 'Extravagant', 'Thrifty', 'Economical', 'Careful'],
            ['Opposite of "Hostile"', 'Friendly', 'Antagonistic', 'Aggressive', 'Bitter'],
        ], 1, fn ($r) => "Select the closest meaning / right substitution for \"{$r[0]}\":", fn ($r) => "\"{$r[0]}\" means \"{$r[1]}\".", 'medium');

        $literaryDevices = G::conceptBank('Literary & Poetic Devices', [
            ['Simile', 'Direct comparison between two unlike things using "like" or "as"', 'Example: Brave as a lion', 'easy'],
            ['Metaphor', 'Implied comparison calling one thing another WITHOUT "like" or "as"', 'Example: Time is a thief', 'easy'],
            ['Personification', 'Giving human feelings or actions to non-human objects or ideas', 'Example: The wind whispered', 'easy'],
            ['Alliteration', 'Repetition of the same initial consonant sound in nearby words', 'Example: Peter Piper picked', 'easy'],
            ['Hyperbole', 'Deliberate extreme exaggeration for emphasis or humour', 'Example: I told you a million times', 'easy'],
            ['Oxymoron', 'Combining two contradictory words side by side', 'Example: Deafening silence, bitter sweet', 'medium'],
            ['Onomatopoeia', 'Words that imitate natural sounds', 'Example: Buzz, hiss, splash, clang', 'easy'],
            ['Irony', 'Contrast between appearance and reality, or saying the opposite of what is meant', 'Verbal, situational, dramatic irony', 'medium'],
            ['Satire', 'Using humour, exaggeration or ridicule to expose human folly or social flaws', 'Critiques society constructively', 'medium'],
            ['Symbolism', 'Using an object or colour to represent a deeper abstract idea', 'Dove = peace; dark storm = turmoil', 'medium'],
            ['Imagery', 'Vivid descriptive language appealing to sight, sound, touch, taste or smell', 'Paints a mental picture', 'easy'],
            ['Enjambment', 'A sentence or thought continuing past the end of one poetic line into the next without punctuation', 'No pause at line break', 'hard'],
            ['Anaphora', 'Repeating the same word or phrase at the beginning of successive clauses/lines', 'Creates rhythm and emphasis', 'hard'],
            ['Allusion', 'Brief indirect reference to a famous historical, mythological or literary figure/event', 'Relies on shared cultural knowledge', 'hard'],
            ['Assonance', 'Repetition of identical vowel sounds inside nearby words', 'Example: The rain in Spain', 'hard'],
            ['Tone vs Mood', 'Tone is the author’s attitude toward the subject; mood is the feeling evoked in the reader', 'Critical, solemn, satirical, nostalgic', 'medium'],
            ['Theme vs Plot', 'Plot is what happens; theme is the underlying universal insight or message', 'E.g. courage, alienation, resilience', 'medium'],
            ['Foreshadowing', 'Subtle hints dropped earlier in a story about events that will occur later', 'Builds suspense', 'medium'],
        ]);

        $readingWriting = G::conceptBank('Reading Comprehension & Formal Writing', [
            ['Letter to the Editor Purpose', 'To draw public and authorities’ attention to civic, social or environmental issues', 'Formal tone, concise & objective', 'easy'],
            ['Formal Letter Salutation', '"Dear Sir/Madam" or "Sir/Ma’am" placed below the Subject line', 'Subscribed by "Yours sincerely/truly"', 'easy'],
            ['Job Application Components', 'A formal cover letter accompanied by a structured Bio-Data / Curriculum Vitae (CV)', 'Highlights qualifications & experience', 'easy'],
            ['Report Writing Tense & Voice', 'Written mostly in past tense and third person / passive voice for objectivity', 'Includes headline, byline, date & place', 'medium'],
            ['Article Writing Structure', 'Title → Byline → Engaging Introduction → Analytical Body Paragraphs → Concluding Suggestion', 'Targets general newspaper/magazine readers', 'easy'],
            ['Discursive Passage Strategy', 'Tracks contrasting viewpoints, tone shifts and logical evidence across paragraphs', 'Look for transition words like "however", "nevertheless"', 'medium'],
            ['Case-Based Data Synthesis', 'Combines text arguments with charts, percentages or survey figures to draw valid conclusions', 'Never assume unstated statistics', 'medium'],
            ['Inference Question Rule', 'Correct answer must be logically supported by textual clues without over-extrapolating', 'Avoid extreme choices like "always/never"', 'hard'],
            ['Fact vs Opinion Distinction', 'Facts are verifiable data; opinions reflect subjective judgements ("should", "best", "unfair")', 'Crucial in critical reasoning', 'medium'],
            ['Author’s Primary Purpose', 'Determine whether passage aims to inform, persuade, critique, analyse or compare', 'Check concluding paragraph for stance', 'medium'],
            ['Analytical Paragraph Rule', 'Summarises trends, comparisons and contrasts from a table/chart (~100–120 words) without personal bias', 'Use comparative phrases like "in contrast"', 'medium'],
            ['Speech Writing Opening', 'Greeting the audience ("Good morning respected Principal…") + clear hook + central theme', 'Persuasive first/second person address', 'easy'],
            ['Notice / Formal Heading Date Format', 'Write full date such as "1 December 2026" (never shorthand like "01/12/26")', 'Standard CBSE formal convention', 'easy'],
            ['Contextual Vocabulary Clue', 'Substitute the candidate synonym back into the sentence to test grammatical and tonal fit', 'Watch for negative prefixes or contrast words', 'medium'],
            ['Cohesion & Coherence', 'Linking paragraphs logically using connectors (furthermore, consequently, conversely)', 'Ensures smooth flow of argument', 'hard'],
            ['Summary / Precis Rule', 'Captures only central ideas in own words at roughly one-third the original length without examples', 'No personal commentary', 'hard'],
            ['Eliminating Distractors in RC', 'Reject choices that are out of scope, opposite to the text, or half-true', 'Verify exact wording against passage', 'medium'],
            ['Tone Identification', 'Look at adjectives and verbs: "alarming, urgent" = cautionary; "balanced, nuanced" = objective', 'Avoid confusing neutral with apathetic', 'hard'],
        ]);

        /* ========================================================= LOGICAL REASONING (BITSAT) */
        $g['English Proficiency & Logical Reasoning|Number & Letter Series Completion'] = G::mix(
            function () {
                $a = G::r(2, 12);
                $d = G::r(2, 9);
                $t1 = $a;
                $t2 = $t1 + $d;
                $t3 = $t2 + 2 * $d;
                $t4 = $t3 + 3 * $d;
                $t5 = $t4 + 4 * $d;

                return G::num("Complete the number series: {$t1}, {$t2}, {$t3}, {$t4}, ___", $t5, [$t4 + 3 * $d, $t5 + $d, $t5 - 2], '', "Differences grow by {$d}: +{$d}, +".(2 * $d).', +'.(3 * $d).', +'.(4 * $d)." ⇒ {$t5}.", 'medium');
            },
            function () {
                $a = G::r(1, 5);
                $r = G::r(2, 3);
                $s = [$a, $a * $r, $a * $r * $r, $a * ($r ** 3)];
                $ans = $a * ($r ** 4);

                return G::num('Find the missing term: '.implode(', ', $s).', ___', $ans, [$ans + $r, $s[3] * 2, $ans - $a], '', "Each term is multiplied by {$r} ⇒ {$s[3]} × {$r} = {$ans}.", 'easy');
            },
            function () {
                $start = G::r(0, 12);
                $step = G::r(2, 4);
                $alpha = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
                $l1 = $alpha[$start];
                $l2 = $alpha[$start + $step];
                $l3 = $alpha[$start + 2 * $step];
                $ans = $alpha[$start + 3 * $step];

                return G::q("Complete the letter series: {$l1}, {$l2}, {$l3}, ___", $ans, [$alpha[$start + 3 * $step + 1], $alpha[($start + 3 * $step + 2) % 26], $alpha[$start + 2 * $step + 1]], "Each letter advances by +{$step} positions in the alphabet ⇒ {$ans}.", 'easy');
            },
            function () {
                $n = G::r(2, 8);

                return G::num('Complete the series: '.($n * $n).', '.(($n + 1) ** 2).', '.(($n + 2) ** 2).', '.(($n + 3) ** 2).', ___', ($n + 4) ** 2, [($n + 4) ** 2 + 1, ($n + 5) ** 2, ($n + 3) ** 2 + 10], '', "Consecutive squares: ({$n}+4)² = ".(($n + 4) ** 2).'.', 'hard');
            },
        );

        $g['English Proficiency & Logical Reasoning|Analogy, Classification & Odd One Out'] = G::mix(
            G::fromTable([
                ['Doctor : Hospital :: Teacher : ?', 'School', 'Court', 'Factory', 'Airport'],
                ['Pen : Write :: Knife : ?', 'Cut', 'Paint', 'Swim', 'Sing'],
                ['Thermometer : Temperature :: Barometer : ?', 'Atmospheric pressure', 'Wind speed', 'Humidity', 'Earthquake'],
                ['Cricket : Pitch :: Boxing : ?', 'Ring', 'Court', 'Track', 'Pool'],
                ['Author : Book :: Sculptor : ?', 'Statue', 'Symphony', 'Poem', 'Blueprint'],
                ['Bird : Nest :: Bee : ?', 'Hive', 'Burrow', 'Den', 'Stable'],
                ['Eye : Myopia :: Tooth : ?', 'Caries / Cavity', 'Cataract', 'Asthma', 'Eczema'],
                ['Japan : Tokyo :: France : ?', 'Paris', 'Berlin', 'Rome', 'Madrid'],
                ['Ammeter : Current :: Voltmeter : ?', 'Potential difference', 'Resistance', 'Charge', 'Power'],
                ['Herbivore : Plants :: Carnivore : ?', 'Meat / Flesh', 'Rocks', 'Water', 'Wood'],
                ['Odd one out: Apple, Mango, Banana, Potato', 'Potato', 'Apple', 'Mango', 'Banana'],
                ['Odd one out: Square, Triangle, Circle, Cube', 'Cube', 'Square', 'Triangle', 'Circle'],
                ['Odd one out: Copper, Iron, Silver, Wood', 'Wood', 'Copper', 'Iron', 'Silver'],
                ['Odd one out: January, May, July, February', 'February', 'January', 'May', 'July'],
                ['Odd one out: Flute, Violin, Guitar, Sitar', 'Flute', 'Violin', 'Guitar', 'Sitar'],
                ['Odd one out: 9, 16, 25, 32', '32', '9', '16', '25'],
                ['Odd one out: Mercury, Venus, Moon, Mars', 'Moon', 'Mercury', 'Venus', 'Mars'],
                ['Odd one out: Meter, Kilometre, Gram, Centimetre', 'Gram', 'Meter', 'Kilometre', 'Centimetre'],
                ['Scale : Length :: Balance : ?', 'Mass', 'Time', 'Volume', 'Speed'],
                ['Soldier : Army :: Sailor : ?', 'Navy', 'Crew', 'Crowd', 'Flock'],
                ['Marathon : Race :: Hibernation : ?', 'Sleep', 'Winter', 'Bear', 'Dream'],
                ['Odometer : Distance :: Speedometer : ?', 'Speed', 'Time', 'Fuel', 'Temperature'],
                ['Botany : Plants :: Ornithology : ?', 'Birds', 'Insects', 'Rocks', 'Stars'],
                ['India : Rupee :: Japan : ?', 'Yen', 'Yuan', 'Won', 'Ringgit'],
                ['Chef : Kitchen :: Pilot : ?', 'Cockpit', 'Garage', 'Stage', 'Library'],
                ['Scissors : Cloth :: Axe : ?', 'Wood', 'Paper', 'Water', 'Glass'],
                ['Odd one out: Rose, Lotus, Lily, Cabbage', 'Cabbage', 'Rose', 'Lotus', 'Lily'],
                ['Odd one out: Lion, Tiger, Leopard, Cow', 'Cow', 'Lion', 'Tiger', 'Leopard'],
                ['Odd one out: Rupee, Dollar, Euro, Kilogram', 'Kilogram', 'Rupee', 'Dollar', 'Euro'],
                ['Odd one out: 11, 13, 17, 21', '21', '11', '13', '17'],
                ['Odd one out: Hydrogen, Oxygen, Nitrogen, Iron', 'Iron', 'Hydrogen', 'Oxygen', 'Nitrogen'],
                ['Odd one out: Keyboard, Mouse, Monitor, Hammer', 'Hammer', 'Keyboard', 'Mouse', 'Monitor'],
            ], 1, fn ($r) => "Solve the analogy / odd-one-out: {$r[0]}", fn ($r) => "Correct answer is \"{$r[1]}\" based on shared category or relationship.", 'medium'),
            function () {
                $p = G::r(2, 32);

                return G::num("Complete the numerical analogy: {$p} : ".($p * $p + 1).' :: '.($p + 2).' : ?', ($p + 2) ** 2 + 1, [($p + 2) ** 2, ($p + 2) * 2, ($p + 2) ** 2 - 1], '', 'Rule is n : n² + 1 ⇒ '.($p + 2).'² + 1 = '.(($p + 2) ** 2 + 1).'.', 'hard');
            }
        );

        $g['English Proficiency & Logical Reasoning|Blood Relations, Direction Sense & Syllogisms'] = G::mix(
            function () {
                [$a0, $b0, $c0] = G::pick([[3, 4, 5], [5, 12, 13], [8, 15, 17], [7, 24, 25]]);
                $k = G::r(1, 7);
                $a = $a0 * $k;
                $b = $b0 * $k;
                $c = $c0 * $k;

                return G::num("A traveller walks {$a} km North, then turns East and walks {$b} km. How far is he from the starting point?", $c, [$a + $b, abs($b - $a), $c + 2], ' km', "Shortest distance = √({$a}² + {$b}²) = {$c} km.", 'easy');
            },
            function () {
                $dirs = ['North', 'East', 'South', 'West', 'North-East', 'South-East', 'South-West', 'North-West'];
                $start = G::r(0, 7);
                $turns = G::pick([['90° clockwise', 2], ['90° anticlockwise', 6], ['180° around', 4], ['45° clockwise', 1], ['45° anticlockwise', 7], ['135° clockwise', 3]]);
                $ans = $dirs[($start + $turns[1]) % 8];

                return G::q("Facing {$dirs[$start]}, Neha turns {$turns[0]}. Which direction is she facing now?", $ans, array_slice(array_values(array_diff($dirs, [$ans])), 0, 3), "Track the turn angle from {$dirs[$start]} → {$ans}.", 'medium');
            },
            G::conceptBank('Blood Relations & Syllogisms', [
                ['Father’s only son’s daughter', 'Daughter (if speaker is the son) or Niece', 'Trace generational tree step by step', 'medium'],
                ['Mother’s brother', 'Maternal Uncle', 'Sibling of mother', 'easy'],
                ['Father’s sister', 'Paternal Aunt', 'Sister of father', 'easy'],
                ['Brother’s wife', 'Sister-in-law', 'Affine relationship', 'easy'],
                ['Daughter’s husband', 'Son-in-law', 'Married into next generation', 'easy'],
                ['Father’s mother', 'Paternal Grandmother', 'Two generations above on father’s side', 'easy'],
                ['Sister’s son', 'Nephew', 'Next generation sibling child', 'easy'],
                ['All A are B; All B are C', 'Therefore, All A are C (and Some C are A)', 'Universal affirmative syllogism', 'easy'],
                ['No A is B; Some B are C', 'Therefore, Some C are definitely NOT A', 'Combine universal negative + particular', 'hard'],
                ['Some A are B; All B are C', 'Therefore, Some A are C', 'Overlap passes through B into C', 'medium'],
                ['All A are B (Converse)', 'Implies "Some B are A" (never "All B are A")', 'Standard syllogism deduction rule', 'medium'],
                ['Either-Or Complementary Pair', 'Statements "Some A are B" and "No A is B" with same subject & predicate when neither follows independently', 'Complementary syllogism pair', 'hard'],
            ])
        );

        $g['English Proficiency & Logical Reasoning|Pattern Recognition, Paper Folding & Spatial Reasoning'] = G::mix(
            function () {
                $n = G::r(1, 5);

                return G::num("A square paper is folded in half {$n} time(s) and 1 hole is punched right through all layers. How many holes appear when unfolded?", 2 ** $n, [$n, 2 * $n, (2 ** $n) + 1], ' holes', "Each fold doubles layers: 2^{$n} = ".(2 ** $n).' holes.', 'medium');
            },
            function () {
                $n = G::r(2, 5);

                return G::num("A cube of side {$n} cm is painted red on all faces and cut into 1 cm³ small cubes. How many small cubes have 3 faces painted?", 8, [12 * ($n - 2), 6 * (($n - 2) ** 2), ($n ** 3)], ' cubes', 'Only the 8 corner cubes always have 3 faces painted.', 'medium');
            },
            function () {
                $n = G::r(3, 6);

                return G::num("A {$n}×{$n}×{$n} painted cube is cut into unit cubes. How many unit cubes have 0 faces painted?", ($n - 2) ** 3, [8, 6 * (($n - 2) ** 2), $n ** 3], ' cubes', "Inner unpainted core has (n−2)³ = ({$n}−2)³ = ".(($n - 2) ** 3).' cubes.', 'hard');
            },
            function () {
                $h = G::r(1, 11);
                $m = G::pick([10, 20, 40, 50]);
                $mh = 11 - $h;
                if ($mh <= 0) {
                    $mh += 12;
                }
                $mm = 60 - $m;

                return G::q("If a clock shows {$h}:{$m}, what time does it show in a vertical mirror?", sprintf('%d:%02d', $mh, $mm), [sprintf('%d:%02d', $h, $mm), sprintf('%d:%02d', ($mh % 12) + 1, $m), sprintf('%d:%02d', 12 - $h, $m)], "Subtract from 11:60 → {$mh}:{$mm}.", 'hard');
            },
        );

        // Map all English pairs cleanly
        $engMap = [
            'Grammar & Syntax|Active & Passive Voice Transformation' => $grammarTransforms,
            'Grammar & Syntax|Direct & Indirect Reported Speech' => $grammarTransforms,
            'Grammar & Syntax|Subject-Verb Agreement Rules' => $grammarTransforms,
            'Grammar & Syntax|Tenses (Simple, Continuous, Perfect)' => $grammarTransforms,
            'Comprehension & Composition|Synonyms, Antonyms & Idioms' => $vocabIdioms,
            'Comprehension & Composition|Factual & Discursive Passages' => $readingWriting,
            'Comprehension & Composition|Formal Letter & Paragraph Writing' => $readingWriting,
        ];
        foreach ($engMap as $k => $fn) {
            [, $sub] = explode('|', $k);
            $g["English|{$sub}"] = $fn;
        }

        // English Core (Class 11 & 12)
        $engCore = [
            'Article Writing, Report Writing & Analytical Speech' => $readingWriting,
            'Case-Based Factual Passages with Comparative Synthesis' => $readingWriting,
            'Formal Letter to Editor, Job Application with Resume' => $readingWriting,
            'Unseen Discursive Passages with Critical Reasoning' => $readingWriting,
            'Irony, Satire & Authorial Perspective in Literature' => $literaryDevices,
            'Poetic Devices: Tone, Alliteration, Imagery & Symbolism' => $literaryDevices,
            'Theme Analysis, Character Sketches & Subtext Comprehension' => $literaryDevices,
        ];
        foreach ($engCore as $sub => $fn) {
            $g["English Core|{$sub}"] = $fn;
        }

        // English Language & Literature (Class 9 & 10)
        $engLit = [
            'Determiners, Articles & Quantifiers' => $grammarTransforms,
            'Reported Speech: Statements & Imperatives' => $grammarTransforms,
            'Sentence Reordering & Error Correction' => $grammarTransforms,
            'Tenses, Modals & Subject-Verb Concord' => $grammarTransforms,
            'Case-based Factual Passages with Data Analysis' => $readingWriting,
            'Discursive Passages with Inference Questions' => $readingWriting,
            'Literary Figures of Speech (Metaphor, Simile, Irony, Personification)' => $literaryDevices,
        ];
        foreach ($engLit as $sub => $fn) {
            $g["English Language & Literature|{$sub}"] = $fn;
        }

        // BITSAT English Proficiency
        $g['English Proficiency & Logical Reasoning|Grammar & Error Spotting Rules'] = $grammarTransforms;
        $g['English Proficiency & Logical Reasoning|Reading Comprehension & Contextual Vocabulary'] = G::mix($readingWriting, $vocabIdioms);
        $g['English Proficiency & Logical Reasoning|Vocabulary: Synonyms, Antonyms & One-Word Substitutions'] = $vocabIdioms;

        return $g;
    }
}
