package Noosphere;
use strict;
use warnings;
use HTML::Parser;

# Decorate text tokens only. Keep TeX4ht's tags, entities, fonts and assets
# byte-for-byte, including styles that must survive collaboration XML/XSL.
sub spaceMake4htDivisionSlashes {
    my ($html) = @_;
    return $html unless defined($html) && $html =~ /(?:cmmi|lmmi|cmsy|lmsy|cmex|lmex)-/;

    my $math_font = qr/(?:\A|\s)(?:rm-)?(?:cmmi|lmmi|cmsy|lmsy|cmex|lmex)-[a-zA-Z0-9-]+(?:\s|\z)/;
    my $slash = qr{(?:&#0*(?:47|8260|8725);|&#x0*(?:2f|2044|2215);|&frasl;|[\x{2044}\x{2215}]|\xE2\x81\x84|\xE2\x88\x95|/)}i;
    my @stack;
    my ($output, $changed, $has_style, $has_marker) = ('', 0, 0, 0);
    my $parser = HTML::Parser->new(api_version => 3);
    $parser->handler(start => sub {
        my ($tag, $attr, $raw) = @_;
        $output .= $raw;
        my $class = $attr->{class} || '';
        my $marker = $class =~ /(?:\A|\s)pl-math-division-slash(?:\s|\z)/;
        $has_marker = 1 if $marker;
        $has_style = 1 if $tag eq 'style' && $class =~ /(?:\A|\s)pl-math-division-spacing(?:\s|\z)/;
        my $parent = @stack ? $stack[-1] : {};
        my $blocked = $parent->{blocked} || $marker
            || $tag =~ /\A(?:a|pre|code|kbd|samp|script|style|textarea|title|noscript|sup|sub|math|svg|mjx-container)\z/
            || $tag =~ /:(?:math|svg)\z/
            || $class =~ /(?:\A|\s)(?:math-display|equation(?:-star)?|align(?:-star)?|eqnarray(?:-star)?|verbatim|lstlisting)(?:\s|\z)/
            || $class =~ /(?:\A|\s)(?:rm-)?(?:cmtt|lmtt|cmti|lmti)-/;
        my $font = $parent->{font} || ($tag eq 'span' && $class =~ $math_font);
        push @stack, {tag => $tag, blocked => $blocked, font => $font}
            unless $tag =~ /\A(?:area|base|br|col|embed|hr|img|input|link|meta|param|source|track|wbr)\z/
                || $raw =~ m{/\s*>\z};
    }, 'tagname, attr, text');
    $parser->handler(end => sub {
        my ($tag, $raw) = @_;
        $output .= $raw;
        for (my $i = $#stack; $i >= 0; $i--) {
            if ($stack[$i]->{tag} eq $tag) { splice @stack, $i; last; }
        }
    }, 'tagname, text');
    $parser->handler(text => sub {
        my ($raw, $cdata) = @_;
        if (!$cdata && @stack && $stack[-1]->{font} && !$stack[-1]->{blocked}
            && $raw !~ m{[a-z][a-z0-9+.-]*://|\bwww\.}i) {
            $changed += $raw =~ s{($slash)}{<span class="pl-math-division-slash">$1</span>}g;
        }
        $output .= $raw;
    }, 'text, is_cdata');
    $parser->handler(default => sub { $output .= $_[0] }, 'text');
    $parser->parse($html);
    $parser->eof;

    return $html unless $changed || $has_marker;
    return $output if $has_style;
    return '<style type="text/css" class="pl-math-division-spacing">'
        . '.pl-math-division-slash { margin-left: 0.14em; margin-right: 0.14em; }'
        . "</style>\n" . $output;
}

1;
