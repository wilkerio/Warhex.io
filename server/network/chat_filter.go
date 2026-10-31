package network

import (
	"strings"
	"unicode"
)

// Basic chat filter (Portuguese, English, Spanish): offensive words are replaced by asterisks
// before the message reaches other players. It is a first layer that protects minors; it does not
// replace moderation. Matching ignores case, accents and common leet substitutions.

var chatFilterWords = map[string]struct{}{}

func init() {
	for _, w := range []string{
		// Portuguese
		"porra", "caralho", "merda", "bosta", "puta", "puto", "viado", "viadinho", "buceta", "bucetinha",
		"cuzao", "arrombado", "arrombada", "babaca", "otario", "otaria", "vagabundo", "vagabunda",
		"filhodaputa", "fdp", "vsf", "pnc", "foder", "fodase", "foda-se", "punheta", "retardado", "mongoloide",
		"macaco", "preto", "crioulo", "nazista", "estupro", "estuprador", "pedofilo", "suicida",
		// English
		"fuck", "fucker", "fucking", "motherfucker", "shit", "bitch", "asshole", "bastard", "dick", "pussy",
		"cunt", "slut", "whore", "nigger", "nigga", "faggot", "fag", "retard", "nazi", "rape", "rapist",
		"pedophile", "kys",
		// Spanish
		"mierda", "joder", "coño", "carajo", "puta", "puto", "gilipollas", "pendejo", "pendeja", "cabron",
		"cabrona", "marica", "maricon", "hijodeputa", "chingar", "chingada", "verga", "culero", "violador",
		"pedofilo", "nazi",
	} {
		chatFilterWords[normalizeFilterWord(w)] = struct{}{}
	}
}

func normalizeFilterWord(w string) string {
	var b strings.Builder
	for _, r := range strings.ToLower(w) {
		switch r {
		case 'á', 'à', 'ã', 'â', 'ä', '4', '@':
			r = 'a'
		case 'é', 'è', 'ê', 'ë', '3':
			r = 'e'
		case 'í', 'ì', 'î', 'ï', '1', '!':
			r = 'i'
		case 'ó', 'ò', 'õ', 'ô', 'ö', '0':
			r = 'o'
		case 'ú', 'ù', 'û', 'ü':
			r = 'u'
		case 'ç', '$', '5':
			r = 's'
		case 'ñ':
			r = 'n'
		case '-', '_', '.', '*':
			continue
		}
		b.WriteRune(r)
	}
	return b.String()
}

// filterChatText masks offensive words, keeping the length of the original text.
func filterChatText(text string) string {
	runes := []rune(text)
	start := -1
	flush := func(end int) {
		if start < 0 {
			return
		}
		word := string(runes[start:end])
		if _, bad := chatFilterWords[normalizeFilterWord(word)]; bad {
			for i := start; i < end; i++ {
				runes[i] = '*'
			}
		}
		start = -1
	}
	for i, r := range runes {
		isWordRune := unicode.IsLetter(r) || unicode.IsDigit(r) || r == '@' || r == '$' || r == '!' || r == '-'
		if isWordRune {
			if start < 0 {
				start = i
			}
		} else {
			flush(i)
		}
	}
	flush(len(runes))
	return string(runes)
}
