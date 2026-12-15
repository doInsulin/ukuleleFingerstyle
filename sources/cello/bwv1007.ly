% Extracted from bwv1007-lys/bwv1007.ly. Only the Prelude is included.
\version "2.18.2"

\include "header.ily"

\include "bwv1007_prelude.ly"

\book {

\score { { \clef "bass" \transpose c c, { \prelude } }
	\layout {  }
	\header { piece = "Prélude" }
	\midi {\tempo 4 = 80}
}
}
