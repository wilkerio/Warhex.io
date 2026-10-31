package network

import "testing"

func TestFilterChatText(t *testing.T) {
	cases := map[string]string{
		"vai se foder agora":      "vai se ***** agora",
		"What the F.U.C.K":        "What the F.U.C.K", // dotted spelling is split by punctuation, not matched
		"you are a b1tch":         "you are a *****",
		"Olá, tudo bem? Boss GG!": "Olá, tudo bem? Boss GG!",
		"esse jogo é uma merda":   "esse jogo é uma *****",
		"classic assassin":        "classic assassin",
	}
	for in, want := range cases {
		if got := filterChatText(in); got != want {
			t.Errorf("filterChatText(%q) = %q, want %q", in, got, want)
		}
	}
}
