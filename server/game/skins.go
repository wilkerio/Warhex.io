package game

import (
	"encoding/json"
	"fmt"
	"io/ioutil"
	"log"
	"math"
	"os"
	"strings"
)

// NonSkinColors is a list of colors for players without skins
var NonSkinColors [][]byte

func InitializeNonSkinColors() {
	rawColors := []string{
		"#00e5ff",
		"#00b8ff",
		"#2979ff",
		"#7c4dff",
		"#b388ff",
		"#00e676",
		"#00c853",
		"#64dd17",
		"#ffd600",
		"#ffab00",
		"#ff9100",
		"#ff6d00",
		"#ff5252",
		"#ff4081",
		"#f500ff",
	}

	NonSkinColors = make([][]byte, len(rawColors))
	for i, hex := range rawColors {
		color := ParseHexColor(hex)
		NonSkinColors[i] = color
	}

	log.Println("Non-skin colors parsed successfully")
}

// SkinData represents all the information required for each skin
type SkinData struct {
	ID            byte   `json:"id"`
	Name          string `json:"name"`
	BaseColor     []byte `json:"-"`          // Preparsed RGB values
	BaseColorHex  string `json:"base_color"` // Original Hex String
	RequiredLevel int    `json:"required_level,omitempty"`
	Cost          int    `json:"cost,omitempty"`
}

// SkinCategory contains all skins grouped by category
type SkinCategory struct {
	Default []SkinData `json:"default"`
	Veteran []SkinData `json:"veteran"`
	Premium []SkinData `json:"premium"`
}

// AllSkins holds all the skin data for all categories
var AllSkins SkinCategory

// GetSkinDataByID retrieves the SkinData for a given ID from AllSkins
func GetSkinDataByID(id byte) (SkinData, bool) {
	for _, category := range []struct {
		Name  string
		Skins []SkinData
	}{
		{"Default", AllSkins.Default},
		{"Veteran", AllSkins.Veteran},
		{"Premium", AllSkins.Premium},
	} {
		for _, skin := range category.Skins {
			if skin.ID == id {
				return skin, true
			}
		}
	}
	return SkinData{}, false
}

// LoadSkins reads the skin data from a JSON file and parses colors
func loadSkins() {
	possiblePaths := []string{
		"data/skins.json",
		"main/data/skins.json",
		"../main/data/skins.json",
		"../data/skins.json",
	}

	var file *os.File
	var err error

	for _, path := range possiblePaths {
		file, err = os.Open(path)
		if err == nil {
			break
		}
	}

	if err != nil {
		log.Fatal("Error opening skin data file, tried multiple paths: ", err)
	}
	defer file.Close()

	data, err := ioutil.ReadAll(file)
	if err != nil {
		log.Fatal("Error reading skin data file:", err)
	}

	err = json.Unmarshal(data, &AllSkins)
	if err != nil {
		log.Fatal("Error unmarshalling skin data:", err)
	}

	// Parse BaseColorHex into BaseColor for each skin
	for _, category := range []*[]SkinData{
		&AllSkins.Default,
		&AllSkins.Veteran,
		&AllSkins.Premium,
	} {
		for i, skin := range *category {
			color := ParseHexColor(skin.BaseColorHex)

			(*category)[i].BaseColor = color
		}
	}

	log.Println("Skins loaded into memory successfully with parsed colors")
}

func GetDefaultSkinByName(name string) (SkinData, bool) {
	nameLower := strings.ToLower(name) // Convert the input name to lowercase

	for _, skin := range AllSkins.Default {
		if strings.ToLower(skin.Name) == nameLower { // Compare names case-insensitively
			return skin, true
		}
	}

	return SkinData{}, false // Return false if no match is found
}

func GetDefaultSkinByID(id byte) (SkinData, bool) {
	for _, skin := range AllSkins.Default {
		if skin.ID == id {
			return skin, true
		}
	}
	return SkinData{}, false
}

func ParseHexColor(hexColor string) []byte {
	// If the color is transparent, return [0, 0, 0] or similar placeholder
	if hexColor == "transparent" {
		return []byte{0, 0, 0}
	}

	// Remove the hash if present
	if len(hexColor) > 0 && hexColor[0] == '#' {
		hexColor = hexColor[1:]
	}

	// Ensure the hexColor is exactly 6 characters (for RGB)
	if len(hexColor) != 6 {
		log.Println("Error: Invalid hex color length:", hexColor)
		return []byte{0, 0, 0} // Default to black if invalid
	}

	// Convert hex string to RGB values
	var r, g, b byte
	_, err := fmt.Sscanf(hexColor, "%02x%02x%02x", &r, &g, &b)
	if err != nil {
		log.Println("Error parsing color:", err)
		return []byte{0, 0, 0} // Default to black if error
	}

	return vividifyColor(r, g, b)
}

func vividifyColor(r, g, b byte) []byte {
	rf := float64(r) / 255.0
	gf := float64(g) / 255.0
	bf := float64(b) / 255.0

	maxv := math.Max(rf, math.Max(gf, bf))
	minv := math.Min(rf, math.Min(gf, bf))
	delta := maxv - minv

	l := (maxv + minv) / 2.0
	s := 0.0
	h := 0.0

	if delta > 0 {
		if l > 0.5 {
			s = delta / (2.0 - maxv - minv)
		} else {
			s = delta / (maxv + minv)
		}

		switch maxv {
		case rf:
			h = (gf - bf) / delta
			if gf < bf {
				h += 6.0
			}
		case gf:
			h = (bf-rf)/delta + 2.0
		default:
			h = (rf-gf)/delta + 4.0
		}
		h /= 6.0
	}

	// Keep all base colors vivid and avoid pastel/washed tones.
	if s < 0.90 {
		s = 0.90
	}
	if l < 0.52 {
		l = 0.52
	} else if l > 0.66 {
		l = 0.66
	}

	rOut, gOut, bOut := hslToRGB(h, s, l)
	return []byte{rOut, gOut, bOut}
}

func hslToRGB(h, s, l float64) (byte, byte, byte) {
	var rf, gf, bf float64
	if s == 0 {
		rf, gf, bf = l, l, l
	} else {
		q := l * (1 + s)
		if l >= 0.5 {
			q = l + s - l*s
		}
		p := 2*l - q
		rf = hueToRGB(p, q, h+1.0/3.0)
		gf = hueToRGB(p, q, h)
		bf = hueToRGB(p, q, h-1.0/3.0)
	}

	r := byte(math.Round(clampColor01(rf) * 255.0))
	g := byte(math.Round(clampColor01(gf) * 255.0))
	b := byte(math.Round(clampColor01(bf) * 255.0))
	return r, g, b
}

func hueToRGB(p, q, t float64) float64 {
	if t < 0 {
		t += 1
	}
	if t > 1 {
		t -= 1
	}
	if t < 1.0/6.0 {
		return p + (q-p)*6*t
	}
	if t < 1.0/2.0 {
		return q
	}
	if t < 2.0/3.0 {
		return p + (q-p)*(2.0/3.0-t)*6
	}
	return p
}

func clampColor01(v float64) float64 {
	if v < 0 {
		return 0
	}
	if v > 1 {
		return 1
	}
	return v
}

// secretNickSkins maps hidden nicknames to a skin they always wear, even if the player has not
// unlocked it. Cosmetic only; the client draws a matching ring and emoji for some of the same names.
var secretNickSkins = map[string]byte{
	// Common secrets
	"warhex":  154, // Aurum
	"neon":    155, // Circuit
	"lenda":   152, // Inferno
	"retro":   159, // Toxic
	"pixel":   157, // Plasma
	"moderno": 165, // Royal (owner test skin)
	"gelo":    153, // Glacier
	"mosca":   100, // Fly
	"peixe":   102, // Goldfish
	// Legendary nicknames (hard to guess)
	"bigbang":     151, // Galaxy
	"hexlendario": 156, // Dragon
	"astral":      158, // Eclipse
	"eldorado":    154, // Aurum
	"ragnarok":    157, // Plasma
	"kraken":      153, // Glacier
	"valhalla":    155, // Circuit
	"phoenix":     152, // Inferno
	"cthulhu":     160, // Iris
	"omega":       158, // Eclipse
}

// legendarySkins are the hidden skins (art lives in client/assets/skins/legendary).
var legendarySkins = map[byte]SkinData{
	151: {ID: 151, Name: "Galaxy", BaseColorHex: "#8f6bff"},
	152: {ID: 152, Name: "Inferno", BaseColorHex: "#ff7a1a"},
	153: {ID: 153, Name: "Glacier", BaseColorHex: "#7cc8f5"},
	154: {ID: 154, Name: "Aurum", BaseColorHex: "#e0a81c"},
	155: {ID: 155, Name: "Circuit", BaseColorHex: "#28d9b4"},
	156: {ID: 156, Name: "Dragon", BaseColorHex: "#2fbf6f"},
	157: {ID: 157, Name: "Plasma", BaseColorHex: "#c13cff"},
	158: {ID: 158, Name: "Eclipse", BaseColorHex: "#ff9a2a"},
	159: {ID: 159, Name: "Toxic", BaseColorHex: "#9be02a"},
	160: {ID: 160, Name: "Iris", BaseColorHex: "#4fd9a0"},
	// Subscriber pack (a reward, not tied to any nickname)
	161: {ID: 161, Name: "Aurora", BaseColorHex: "#46f0b4"},
	162: {ID: 162, Name: "Obsidian", BaseColorHex: "#ff8a24"},
	163: {ID: 163, Name: "Prism", BaseColorHex: "#e08af0"},
	164: {ID: 164, Name: "Tempest", BaseColorHex: "#7ea8ff"},
	165: {ID: 165, Name: "Royal", BaseColorHex: "#9a4cf0"},
	// Supporter pack (donors and the Apoiador role)
	166: {ID: 166, Name: "Sakura", BaseColorHex: "#f08ab8"},
	167: {ID: 167, Name: "Abyss", BaseColorHex: "#2fc6d0"},
	168: {ID: 168, Name: "Synthwave", BaseColorHex: "#ff4ad0"},
	169: {ID: 169, Name: "Emerald", BaseColorHex: "#34c97a"},
	170: {ID: 170, Name: "Halo", BaseColorHex: "#9cc4ff"},
	// Welcome gift for logging in with Discord
	171: {ID: 171, Name: "Hearth", BaseColorHex: "#ffb450"},
	// Level rewards: level L unlocks skin 16+L
	17: {ID: 17, Name: "Recruta", BaseColorHex: "#616c86"},
	18: {ID: 18, Name: "Cadete", BaseColorHex: "#73825e"},
	19: {ID: 19, Name: "Soldado", BaseColorHex: "#876783"},
	20: {ID: 20, Name: "Cabo", BaseColorHex: "#547f78"},
	21: {ID: 21, Name: "Sargento", BaseColorHex: "#a28f79"},
	22: {ID: 22, Name: "Tenente", BaseColorHex: "#675e82"},
	23: {ID: 23, Name: "Capitão", BaseColorHex: "#5e815d"},
	24: {ID: 24, Name: "Major", BaseColorHex: "#805664"},
	25: {ID: 25, Name: "Coronel", BaseColorHex: "#4d6776"},
	26: {ID: 26, Name: "General", BaseColorHex: "#787957"},
	27: {ID: 27, Name: "Quartzo", BaseColorHex: "#9a52a8"},
	28: {ID: 28, Name: "Ametista", BaseColorHex: "#4ea37c"},
	29: {ID: 29, Name: "Topázio", BaseColorHex: "#a16e5b"},
	30: {ID: 30, Name: "Jade", BaseColorHex: "#4249a9"},
	31: {ID: 31, Name: "Opala", BaseColorHex: "#88c769"},
	32: {ID: 32, Name: "Safira", BaseColorHex: "#a44f86"},
	33: {ID: 33, Name: "Rubi", BaseColorHex: "#4c9ca1"},
	34: {ID: 34, Name: "Esmeralda", BaseColorHex: "#a89145"},
	35: {ID: 35, Name: "Turmalina", BaseColorHex: "#5c328e"},
	36: {ID: 36, Name: "Diamante", BaseColorHex: "#548b56"},
	37: {ID: 37, Name: "Brasa", BaseColorHex: "#b67946"},
	38: {ID: 38, Name: "Maré", BaseColorHex: "#5d4cba"},
	39: {ID: 39, Name: "Brisa", BaseColorHex: "#69b05f"},
	40: {ID: 40, Name: "Relâmpago", BaseColorHex: "#d13a86"},
	41: {ID: 41, Name: "Geada", BaseColorHex: "#5ebbdd"},
	42: {ID: 42, Name: "Duna", BaseColorHex: "#b5ae46"},
	43: {ID: 43, Name: "Raiz", BaseColorHex: "#9545b9"},
	44: {ID: 44, Name: "Orquídea", BaseColorHex: "#3dcc72"},
	45: {ID: 45, Name: "Cometa", BaseColorHex: "#af302f"},
	46: {ID: 46, Name: "Supernova", BaseColorHex: "#556894"},
	47: {ID: 47, Name: "Fênix", BaseColorHex: "#b5a358"},
	48: {ID: 48, Name: "Dragão", BaseColorHex: "#bca660"},
	49: {ID: 49, Name: "Titã", BaseColorHex: "#aba36e"},
	50: {ID: 50, Name: "Quimera", BaseColorHex: "#d3b24a"},
	51: {ID: 51, Name: "Hidra", BaseColorHex: "#e0cd7b"},
	52: {ID: 52, Name: "Leviatã", BaseColorHex: "#bba95b"},
	53: {ID: 53, Name: "Valquíria", BaseColorHex: "#baa25b"},
	54: {ID: 54, Name: "Oráculo", BaseColorHex: "#c9b051"},
	55: {ID: 55, Name: "Imortal", BaseColorHex: "#b79636"},
	56: {ID: 56, Name: "Mestre Hex", BaseColorHex: "#96895e"},
	// Season skins (Natal 2026), earned with season points
	57: {ID: 57, Name: "Gorro de Natal", BaseColorHex: "#e02838"},
	58: {ID: 58, Name: "Floco de Neve", BaseColorHex: "#2a6ed2"},
	59: {ID: 59, Name: "Presente", BaseColorHex: "#26964f"},
	60: {ID: 60, Name: "Papai Noel Hex", BaseColorHex: "#d21e30"},
	61: {ID: 61, Name: "Confete", BaseColorHex: "#8a3cdc"},
	62: {ID: 62, Name: "Máscara", BaseColorHex: "#1fa56f"},
	63: {ID: 63, Name: "Samba", BaseColorHex: "#1f8c3c"},
	64: {ID: 64, Name: "Rei Momo Hex", BaseColorHex: "#8a3cdc"},
	65: {ID: 65, Name: "Ovo Colorido", BaseColorHex: "#b98be0"},
	66: {ID: 66, Name: "Coelhinho", BaseColorHex: "#5a8ee0"},
	67: {ID: 67, Name: "Cenoura", BaseColorHex: "#ff8c1e"},
	68: {ID: 68, Name: "Coelho Dourado Hex", BaseColorHex: "#ffd45a"},
	69: {ID: 69, Name: "Bandeirinhas", BaseColorHex: "#e0883a"},
	70: {ID: 70, Name: "Fogueira", BaseColorHex: "#ff6414"},
	71: {ID: 71, Name: "Milho", BaseColorHex: "#ffd73c"},
	72: {ID: 72, Name: "Chapéu de Palha Hex", BaseColorHex: "#ebbe5a"},
	73: {ID: 73, Name: "Abóbora", BaseColorHex: "#ff9628"},
	74: {ID: 74, Name: "Teia", BaseColorHex: "#46286e"},
	75: {ID: 75, Name: "Fantasminha", BaseColorHex: "#6e64c8"},
	76: {ID: 76, Name: "Bruxa Hex", BaseColorHex: "#8a3cdc"},
	// Country flags, open to everybody
	172: {ID: 172, Name: "Portugal", BaseColorHex: "#ff0000"},
	173: {ID: 173, Name: "Espanha", BaseColorHex: "#f1bf00"},
	174: {ID: 174, Name: "México", BaseColorHex: "#006847"},
	175: {ID: 175, Name: "Colômbia", BaseColorHex: "#fcd116"},
	176: {ID: 176, Name: "Peru", BaseColorHex: "#d91023"},
	177: {ID: 177, Name: "Uruguai", BaseColorHex: "#0038a8"},
	178: {ID: 178, Name: "Paraguai", BaseColorHex: "#d52b1e"},
	179: {ID: 179, Name: "Venezuela", BaseColorHex: "#00247d"},
	180: {ID: 180, Name: "Bolívia", BaseColorHex: "#f9e100"},
	181: {ID: 181, Name: "Equador", BaseColorHex: "#ffdd00"},
	182: {ID: 182, Name: "Holanda", BaseColorHex: "#21468b"},
	183: {ID: 183, Name: "Polônia", BaseColorHex: "#dc143c"},
	184: {ID: 184, Name: "Noruega", BaseColorHex: "#ba0c2f"},
	185: {ID: 185, Name: "Dinamarca", BaseColorHex: "#c60c30"},
	186: {ID: 186, Name: "Finlândia", BaseColorHex: "#003580"},
	187: {ID: 187, Name: "Áustria", BaseColorHex: "#ed2939"},
	188: {ID: 188, Name: "Índia", BaseColorHex: "#ff9933"},
	189: {ID: 189, Name: "Indonésia", BaseColorHex: "#ce1126"},
	190: {ID: 190, Name: "Egito", BaseColorHex: "#ce1126"},
	191: {ID: 191, Name: "Nigéria", BaseColorHex: "#008751"},
	192: {ID: 192, Name: "Austrália", BaseColorHex: "#00008b"},
	193: {ID: 193, Name: "Nova Zelândia", BaseColorHex: "#00247d"},
	194: {ID: 194, Name: "Romênia", BaseColorHex: "#fcd116"},
	195: {ID: 195, Name: "Hungria", BaseColorHex: "#cd2a3e"},
	196: {ID: 196, Name: "Bulgária", BaseColorHex: "#00966e"},
	197: {ID: 197, Name: "Cuba", BaseColorHex: "#002a8f"},
	198: {ID: 198, Name: "Costa Rica", BaseColorHex: "#002b7f"},
	199: {ID: 199, Name: "Filipinas", BaseColorHex: "#0038a8"},
}

// GetLegendarySkin returns a hidden legendary skin with its colour parsed.
func GetLegendarySkin(id byte) (SkinData, bool) {
	skin, ok := legendarySkins[id]
	if !ok {
		return SkinData{}, false
	}
	skin.BaseColor = ParseHexColor(skin.BaseColorHex)
	return skin, true
}

// SecretNickSkin returns the skin a secret nickname wears.
func SecretNickSkin(name string) (byte, bool) {
	id, ok := secretNickSkins[strings.ToLower(strings.TrimSpace(name))]
	return id, ok
}

// OnEasterEgg is set by the network layer: it records a discovery and announces new ones.
var OnEasterEgg func(id string, finder string)

// SecretNickNames lists every nickname that carries a secret.
func SecretNickNames() []string {
	names := make([]string, 0, len(secretNickSkins))
	for name := range secretNickSkins {
		names = append(names, name)
	}
	return names
}

// OnEasterEggNick reports a secret nickname the moment somebody joins with it.
func OnEasterEggNick(nick string) {
	if OnEasterEgg != nil {
		OnEasterEgg("nick:"+strings.ToLower(strings.TrimSpace(nick)), strings.TrimSpace(nick))
	}
}
