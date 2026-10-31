package main

import (
	"bytes"
	"encoding/json"
	"log"
	"net/http"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"time"
)

// notifyServerOnline tells the community Discord channel that the game server just (re)started.
// It only runs when DISCORD_NOTICE_WEBHOOK_URL is set, so set it on ONE server of the deployment.
// A cooldown file keeps a crash loop from flooding the channel.
func notifyServerOnline() {
	webhook := strings.TrimSpace(os.Getenv("DISCORD_NOTICE_WEBHOOK_URL"))
	if webhook == "" {
		return
	}
	const cooldown = 10 * time.Minute
	stamp := filepath.Join(os.TempDir(), "warhex_notice_last")
	if raw, err := os.ReadFile(stamp); err == nil {
		if last, err := strconv.ParseInt(strings.TrimSpace(string(raw)), 10, 64); err == nil && time.Since(time.Unix(last, 0)) < cooldown {
			return
		}
	}

	gameURL := strings.TrimSpace(os.Getenv("WARHEX_PUBLIC_URL"))
	if gameURL == "" {
		gameURL = "https://warhex.io"
	}
	payload, err := json.Marshal(map[string]any{
		"username": "Warhex.io Status",
		"embeds": []map[string]any{{
			"title":       "🟢 Servidor online · Server online · Servidor en línea",
			"description": "O servidor do Warhex.io acabou de reiniciar. Os 3 chefes do mundo (❄ Glacius, ☀ Solaris, 🔥 Pyros) estão se montando.\n\nThe server just restarted. The 3 world bosses are assembling.\n\nEl servidor acaba de reiniciarse. Los 3 jefes del mundo se están armando.\n\n▶ **" + gameURL + "**",
			"url":         gameURL,
			"color":       0x8F6BFF,
		}},
	})
	if err != nil {
		return
	}
	client := &http.Client{Timeout: 8 * time.Second}
	resp, err := client.Post(webhook, "application/json", bytes.NewReader(payload))
	if err != nil {
		log.Printf("discord notice: post failed: %v", err)
		return
	}
	defer resp.Body.Close()
	if resp.StatusCode >= 300 {
		log.Printf("discord notice: unexpected status %d", resp.StatusCode)
		return
	}
	_ = os.WriteFile(stamp, []byte(strconv.FormatInt(time.Now().Unix(), 10)), 0o644)
	log.Println("discord notice: server online notice sent")
}
