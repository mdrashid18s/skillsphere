<?php

namespace App\Services\Testing\Import;

use DOMElement;
use DOMNode;

/**
 * Word equations (Office Math, OMML) as LaTeX, so formulas made with Word's equation tool are drawn
 * like formulas written in the question editor. Covers what school and entrance questions use:
 * fractions, powers, indices, roots, brackets, sums / integrals, limits, functions, accents, matrices.
 */
class OmmlToLatex
{
    public const NS = 'http://schemas.openxmlformats.org/officeDocument/2006/math';

    /** @var array<string, string> Unicode symbols Word puts in equations → LaTeX commands. */
    private const SYMBOLS = [
        'α' => '\alpha', 'β' => '\beta', 'γ' => '\gamma', 'δ' => '\delta', 'ε' => '\epsilon', 'θ' => '\theta', 'λ' => '\lambda',
        'μ' => '\mu', 'π' => '\pi', 'ρ' => '\rho', 'σ' => '\sigma', 'τ' => '\tau', 'φ' => '\phi', 'ω' => '\omega', 'η' => '\eta',
        'Δ' => '\Delta', 'Σ' => '\Sigma', 'Ω' => '\Omega', 'Π' => '\Pi', 'Φ' => '\Phi', 'Λ' => '\Lambda', 'Θ' => '\Theta',
        '×' => '\times', '÷' => '\div', '±' => '\pm', '∓' => '\mp', '≤' => '\le', '≥' => '\ge', '≠' => '\neq', '≈' => '\approx',
        '→' => '\rightarrow', '←' => '\leftarrow', '⇒' => '\Rightarrow', '⇌' => '\rightleftharpoons', '∞' => '\infty', '°' => '^{\circ}',
        '·' => '\cdot', '∂' => '\partial', '∇' => '\nabla', '∈' => '\in', '∉' => '\notin', '⊂' => '\subset', '∪' => '\cup', '∩' => '\cap',
        '∴' => '\therefore', '∠' => '\angle', '⊥' => '\perp', '∥' => '\parallel', '−' => '-', '′' => "'",
    ];

    /** @var array<string, string> Big operators. */
    private const NARY = ['∑' => '\sum', '∫' => '\int', '∬' => '\iint', '∮' => '\oint', '∏' => '\prod', '⋃' => '\bigcup', '⋂' => '\bigcap'];

    /** @var array<string, string> Accents (the combining character Word stores) → LaTeX. */
    private const ACCENTS = ["\u{20D7}" => '\vec', "\u{0302}" => '\hat', "\u{0305}" => '\overline', "\u{0304}" => '\bar', "\u{0307}" => '\dot', "\u{0303}" => '\tilde'];

    public function convert(DOMNode $node): string
    {
        return trim((string) preg_replace('/\s+/', ' ', $this->node($node)));
    }

    private function node(DOMNode $node): string
    {
        if (! $node instanceof DOMElement) {
            return '';
        }
        if ($node->namespaceURI !== self::NS) {
            return $this->children($node);
        }

        return match ($node->localName) {
            'r' => $this->text($node),
            'f' => '\frac{'.$this->part($node, 'num').'}{'.$this->part($node, 'den').'}',
            'sSup' => '{'.$this->part($node, 'e').'}^{'.$this->part($node, 'sup').'}',
            'sSub' => '{'.$this->part($node, 'e').'}_{'.$this->part($node, 'sub').'}',
            'sSubSup' => '{'.$this->part($node, 'e').'}_{'.$this->part($node, 'sub').'}^{'.$this->part($node, 'sup').'}',
            'sPre' => '{}_{'.$this->part($node, 'sub').'}^{'.$this->part($node, 'sup').'}{'.$this->part($node, 'e').'}',
            'rad' => $this->radical($node),
            'd' => $this->delimiter($node),
            'nary' => $this->nary($node),
            'func' => $this->part($node, 'fName').' '.$this->part($node, 'e'),
            'limLow' => '{'.$this->part($node, 'e').'}_{'.$this->part($node, 'lim').'}',
            'limUpp' => '{'.$this->part($node, 'e').'}^{'.$this->part($node, 'lim').'}',
            'acc' => $this->accent($node),
            'bar' => '\overline{'.$this->part($node, 'e').'}',
            'groupChr' => '\underbrace{'.$this->part($node, 'e').'}',
            'm' => $this->matrix($node),
            'eqArr' => '\begin{aligned}'.implode(' \\\\ ', array_map(fn ($e) => $this->children($e), $this->direct($node, 'e'))).'\end{aligned}',
            'rPr', 'ctrlPr', 'fPr', 'sSupPr', 'sSubPr', 'sSubSupPr', 'radPr', 'dPr', 'naryPr', 'funcPr', 'accPr', 'barPr', 'mPr', 'eqArrPr', 'limLowPr', 'limUppPr', 'boxPr', 'borderBoxPr', 'groupChrPr', 'sPrePr', 'oMathParaPr' => '',
            default => $this->children($node),
        };
    }

    private function children(DOMNode $node): string
    {
        $out = '';
        foreach ($node->childNodes as $child) {
            $out .= $this->node($child);
        }

        return $out;
    }

    /** The first direct child <m:$name>, converted. */
    private function part(DOMElement $node, string $name): string
    {
        $found = $this->direct($node, $name);

        return $found ? trim($this->children($found[0])) : '';
    }

    /** @return list<DOMElement> */
    private function direct(DOMElement $node, string $name): array
    {
        $out = [];
        foreach ($node->childNodes as $child) {
            if ($child instanceof DOMElement && $child->namespaceURI === self::NS && $child->localName === $name) {
                $out[] = $child;
            }
        }

        return $out;
    }

    /** A property value, e.g. <m:dPr><m:begChr m:val="["/></m:dPr>. */
    private function prop(DOMElement $node, string $pr, string $name): ?string
    {
        foreach ($this->direct($node, $pr) as $props) {
            foreach ($this->direct($props, $name) as $p) {
                return $p->getAttributeNS(self::NS, 'val');
            }
        }

        return null;
    }

    private function text(DOMElement $run): string
    {
        $text = '';
        foreach ($run->getElementsByTagNameNS(self::NS, 't') as $t) {
            $text .= $t->textContent;
        }
        $out = '';
        foreach (preg_split('//u', $text, -1, PREG_SPLIT_NO_EMPTY) ?: [] as $ch) {
            if (isset(self::SYMBOLS[$ch])) {
                $out .= self::SYMBOLS[$ch].' ';
            } elseif (in_array($ch, ['{', '}', '%', '#', '&', '_'], true)) {
                $out .= '\\'.$ch;
            } else {
                $out .= $ch;
            }
        }
        // Common functions written as plain letters.
        $out = (string) preg_replace('/(?<![\\\\a-zA-Z])(sin|cos|tan|cot|sec|cosec|csc|log|ln|lim|exp)(?![a-zA-Z])/', '\\\\$1 ', $out);

        return str_replace('\\cosec ', '\\operatorname{cosec} ', $out);
    }

    private function radical(DOMElement $node): string
    {
        $degree = $this->part($node, 'deg');

        return $degree !== '' ? '\sqrt['.$degree.']{'.$this->part($node, 'e').'}' : '\sqrt{'.$this->part($node, 'e').'}';
    }

    private function delimiter(DOMElement $node): string
    {
        $open = $this->prop($node, 'dPr', 'begChr') ?? '(';
        $close = $this->prop($node, 'dPr', 'endChr') ?? ')';
        $sep = $this->prop($node, 'dPr', 'sepChr') ?? ',';
        $map = fn (string $c) => match ($c) {
            '' => '.', '{' => '\{', '}' => '\}', '|' => '|', '‖' => '\|', '⟨' => '\langle', '⟩' => '\rangle', '⌊' => '\lfloor', '⌋' => '\rfloor', '⌈' => '\lceil', '⌉' => '\rceil',
            default => $c,
        };
        $inside = implode($sep, array_map(fn ($e) => trim($this->children($e)), $this->direct($node, 'e')));

        return '\left'.$map($open).' '.$inside.' \right'.$map($close);
    }

    private function nary(DOMElement $node): string
    {
        $chr = $this->prop($node, 'naryPr', 'chr') ?? '∫';
        $op = self::NARY[$chr] ?? '\int';
        $sub = $this->part($node, 'sub');
        $sup = $this->part($node, 'sup');

        return $op.($sub !== '' ? '_{'.$sub.'}' : '').($sup !== '' ? '^{'.$sup.'}' : '').' '.$this->part($node, 'e');
    }

    private function accent(DOMElement $node): string
    {
        $chr = $this->prop($node, 'accPr', 'chr') ?? "\u{0302}";

        return (self::ACCENTS[$chr] ?? '\hat').'{'.$this->part($node, 'e').'}';
    }

    private function matrix(DOMElement $node): string
    {
        $rows = array_map(
            fn ($row) => implode(' & ', array_map(fn ($e) => trim($this->children($e)), $this->direct($row, 'e'))),
            $this->direct($node, 'mr'),
        );

        return '\begin{matrix}'.implode(' \\\\ ', $rows).'\end{matrix}';
    }
}
