package network

import (
	"bytes"
	"encoding/json"
	"fmt"
	"log"
	"net/http"
	"os"
	"strings"
	"sync"
	"time"

	"github.com/gorilla/websocket"

	"server/game"
)

// Easter egg discovery. The first time anybody finds an egg, the bot announces it in Discord
// (DISCORD_EGG_WEBHOOK_URL) without saying which one. Found eggs are kept in a small JSON file.

var (
	eggMu    sync.Mutex
	eggFound = map[string]string{} // id -> finder nickname
	eggLoad  sync.Once
)

// Every egg that can be found. Client-reported ids are checked against this list.
func eggCatalog() map[string]bool {
	ids := map[string]bool{
		"code:konami": true, "code:aura": true, "code:bloble": true,
		"code:pizza": true, "code:gelo": true, "code:fogo": true, "code:fumaca": true,
		"score:1m": true, "score:10m": true, "score:100m": true,
		"boss:flawless:glacius": true, "boss:flawless:solaris": true, "boss:flawless:pyros": true,
	}
	for _, nick := range game.SecretNickNames() {
		if nick == "moderno" {
			continue // the owner's own test nickname never counts as a discovery
		}
		ids["nick:"+nick] = true
	}
	return ids
}

func eggsFilePath() string {
	if p := strings.TrimSpace(os.Getenv("EGGS_FILE")); p != "" {
		return p
	}
	return "data/eggs_found.json"
}

func loadEggsLocked() {
	eggLoad.Do(func() {
		raw, err := os.ReadFile(eggsFilePath())
		if err != nil {
			return
		}
		_ = json.Unmarshal(raw, &eggFound)
	})
}

func saveEggsLocked() {
	raw, err := json.MarshalIndent(eggFound, "", "  ")
	if err != nil {
		return
	}
	if err := os.WriteFile(eggsFilePath(), raw, 0o644); err != nil {
		log.Printf("easter eggs: could not save %s: %v", eggsFilePath(), err)
	}
}

func init() {
	game.OnEasterEgg = reportEasterEgg
}

// reportEasterEgg records a discovery; only a brand new egg is announced.
func reportEasterEgg(id string, finder string) {
	id = strings.ToLower(strings.TrimSpace(id))
	catalog := eggCatalog()
	if !catalog[id] {
		return
	}
	finder = strings.TrimSpace(finder)
	if finder == "" {
		finder = "?"
	}
	// The game owner (name tagged OWNER_) and local test servers never count as a discovery nor get announced
	if strings.HasPrefix(strings.ToUpper(finder), "OWNER_") || os.Getenv("WARHEX_DEV_AUTH") == "on" {
		return
	}

	eggMu.Lock()
	loadEggsLocked()
	if _, seen := eggFound[id]; seen {
		eggMu.Unlock()
		return
	}
	eggFound[id] = finder
	found := len(eggFound)
	saveEggsLocked()
	eggMu.Unlock()

	go announceEasterEgg(id, finder, found, len(catalog))
}

// eggKind names the kind of egg without revealing which one it is.
func eggKind(id string) string {
	switch {
	case strings.HasPrefix(id, "nick:"):
		return "👑 Nick secreto · Secret nickname · Nick secreto"
	case strings.HasPrefix(id, "code:"):
		return "⌨️ Código do chat · Chat code · Código de chat"
	case strings.HasPrefix(id, "score:"):
		return "🏆 Marco de score · Score milestone · Hito de puntos"
	case strings.HasPrefix(id, "boss:"):
		return "🐉 Segredo dos chefes · Boss secret · Secreto de los jefes"
	}
	return "🥚 Easter egg"
}

// postDiscordEmbed sends one embed through the egg webhook (no pings).
func postDiscordEmbed(title, description string, color int) {
	url := strings.TrimSpace(os.Getenv("DISCORD_EGG_WEBHOOK_URL"))
	if url == "" {
		return
	}
	body, _ := json.Marshal(map[string]any{
		"username":         "Warhex Easter Eggs",
		"allowed_mentions": map[string]any{"parse": []string{}},
		"embeds": []map[string]any{{
			"title":       title,
			"description": description,
			"color":       color,
			"footer":      map[string]string{"text": "warhex.io"},
		}},
	})
	client := &http.Client{Timeout: 8 * time.Second}
	resp, err := client.Post(url, "application/json", bytes.NewReader(body))
	if err != nil {
		log.Printf("easter eggs: webhook failed: %v", err)
		return
	}
	resp.Body.Close()
}

func announceEasterEgg(id string, finder string, found, total int) {
	left := total - found
	description := fmt.Sprintf(
		"%s\n\n"+
			"🇧🇷 **%s** acabou de achar um easter egg que ninguém tinha descoberto! Já são **%d de %d**. Faltam %d.\n"+
			"🇺🇸 **%s** just found an easter egg nobody had discovered! **%d of %d** found, %d to go.\n"+
			"🇪🇸 ¡**%s** acaba de encontrar un easter egg que nadie había descubierto! **%d de %d**, faltan %d.",
		eggKind(id), finder, found, total, left, finder, found, total, left, finder, found, total, left)
	postDiscordEmbed("🥚 Easter egg descoberto!", description, 0xFFC857)
}

// announceSmoke tells Discord somebody dropped the smoke cloud (limited by the 3 hour cooldown).
func announceSmoke(finder string) {
	description := fmt.Sprintf(
		"🇧🇷 **%s** soltou uma nuvem de fumaça em todo mundo!\n"+
			"🇺🇸 **%s** dropped a smoke cloud on everyone!\n"+
			"🇪🇸 ¡**%s** soltó una nube de humo sobre todos!",
		finder, finder, finder)
	postDiscordEmbed("💨 Fumaça!", description, 0xC9CCD6)
}

// handleClientEgg: the client reports an egg it triggered ({"id": "code:konami"}).
func handleClientEgg(conn *websocket.Conn, payload []byte) {
	if len(payload) == 0 || len(payload) > 80 {
		return
	}
	var msg struct {
		ID string `json:"id"`
	}
	if err := json.Unmarshal(payload, &msg); err != nil {
		return
	}
	player, ok := game.GetPlayerByConn(conn)
	if !ok {
		return
	}
	name := strings.TrimSpace(strings.Trim(string(player.Name[:]), string(rune(0))))
	reportEasterEgg(msg.ID, name)
}
