package network

import (
	"encoding/json"
	"fmt"
	"server/game"
	"time"

	"github.com/gorilla/websocket"
)

// Clan intrigue: a player can pay Aura to wear another clan's tag for a while (disguise), to slip into a
// clan as a hidden spy, and a spy can pay to betray: leave the clan and destroy a clanmate's Commander.
// Members can pay to check someone: a fake tag is torn off, a spy is thrown out, and the checker is paid.
// The server charges, checks and decides everything; the client only asks.

const (
	clanDisguiseCost   uint16 = 800
	clanUnmaskCost     uint16 = 150
	clanUnmaskReward   uint16 = 400
	clanInfiltrateCost uint16 = 2500
	clanStrikeCost     uint16 = 1500
	clanDisguiseFor           = 3 * time.Minute
	clanTraitorFor            = 3 * time.Minute
)

// tagOverride replaces the tag other players see over someone's name for a while. Guarded by clanMu.
type tagOverride struct {
	player *game.Player
	tag    string
	clanID uint32
	kind   string // "disguise" | "traitor"
	until  time.Time
}

var tagOverrides = map[game.ID]*tagOverride{}

func sendNotice(conn *websocket.Conn, text string) {
	if conn == nil {
		return
	}
	body, err := json.Marshal(map[string]string{"t": text})
	if err != nil {
		return
	}
	sendToClient(conn, EncodeMessage(Message{Type: MessageTypeNotice, Payload: body}), nil)
}

func broadcastNotice(text string) {
	body, err := json.Marshal(map[string]string{"t": text})
	if err != nil {
		return
	}
	broadcastToAll(EncodeMessage(Message{Type: MessageTypeNotice, Payload: body}))
}

// activeOverrideLocked returns the live override of a player. Caller holds clanMu.
func activeOverrideLocked(id game.ID) *tagOverride {
	o := tagOverrides[id]
	if o == nil || time.Now().After(o.until) {
		return nil
	}
	return o
}

// clanOverrideTick drops expired overrides and shows the real tag again.
func clanOverrideTick() {
	var done []*game.Player
	clanMu.Lock()
	now := time.Now()
	for id, o := range tagOverrides {
		if now.After(o.until) {
			delete(tagOverrides, id)
			if o.player != nil {
				done = append(done, o.player)
			}
		}
	}
	clanMu.Unlock()
	for _, p := range done {
		broadcastClanTag(p)
	}
}

func init() {
	go func() {
		t := time.NewTicker(5 * time.Second)
		defer t.Stop()
		for range t.C {
			clanOverrideTick()
		}
	}()
}

func clanSpendAura(conn *websocket.Conn, player *game.Player, cost uint16) bool {
	if !player.SpendPower(cost) {
		sendNotice(conn, fmt.Sprintf("Aura insuficiente: custa %d.", cost))
		return false
	}
	sendResourceUpdate(player)
	return true
}

// clanIntrigue handles disguise / unmask / infiltrate / betray and sends its own feedback.
func clanIntrigue(conn *websocket.Conn, player *game.Player, act clanAction) {
	switch act.Action {
	case "disguise":
		clanMu.Lock()
		target := clans[act.ID]
		own := clanByConn[conn]
		busy := activeOverrideLocked(player.ID) != nil
		ok := target != nil && (own == nil || own.id != target.id) && !busy
		name := ""
		if target != nil {
			name = target.name
		}
		clanMu.Unlock()
		if !ok {
			sendNotice(conn, "Não dá para se disfarçar agora.")
			return
		}
		if !clanSpendAura(conn, player, clanDisguiseCost) {
			return
		}
		clanMu.Lock()
		tagOverrides[player.ID] = &tagOverride{player: player, tag: name, clanID: act.ID, kind: "disguise", until: time.Now().Add(clanDisguiseFor)}
		clanMu.Unlock()
		broadcastClanTag(player)
		sendNotice(conn, fmt.Sprintf("Disfarçado com a tag [%s] por 3 minutos.", name))

	case "infiltrate":
		clanMu.Lock()
		c := clans[act.ID]
		ok := c != nil && clanByConn[conn] == nil && len(c.members) < clanMaxMembers
		clanMu.Unlock()
		if !ok {
			sendNotice(conn, "Não dá para infiltrar esse clã agora.")
			return
		}
		if !clanSpendAura(conn, player, clanInfiltrateCost) {
			return
		}
		clanMu.Lock()
		c = clans[act.ID]
		if c == nil || clanByConn[conn] != nil || len(c.members) >= clanMaxMembers {
			clanMu.Unlock()
			game.GrantPower(player, clanInfiltrateCost) // refund
			sendResourceUpdate(player)
			return
		}
		dropPendingLocked(conn)
		nextMemberID++
		m := &clanMember{key: nextMemberID, conn: conn, player: player, name: playerDisplayName(player), spy: true}
		c.members = append(c.members, m)
		clanByConn[conn] = c
		memberByConn[conn] = m
		player.ClanID.Store(c.id)
		clanName := c.name
		clanMu.Unlock()
		broadcastClanTag(player)
		refreshAllClanStates()
		sendNotice(conn, fmt.Sprintf("Você se infiltrou no clã [%s]. Ninguém sabe.", clanName))

	case "unmask":
		admin := player.IsOwnerGodMode() // the game owner can check anyone, from anywhere, for free
		clanMu.Lock()
		own := clanByConn[conn]
		clanMu.Unlock()
		if own == nil && !admin {
			return
		}
		if !clanSpendAura(conn, player, clanUnmaskCost) {
			return
		}
		var exposed *game.Player
		var exposedName, what string
		var members []*websocket.Conn
		clanMu.Lock()
		c := clanByConn[conn]
		if admin {
			// Any player: a fake tag of any clan, or a spy hidden in any clan
			if act.Target != 0 {
				if o := activeOverrideLocked(game.ID(act.Target)); o != nil && o.kind == "disguise" {
					exposed, exposedName, what = o.player, playerDisplayName(o.player), "tag falsa"
					delete(tagOverrides, game.ID(act.Target))
				} else {
					for _, cl := range clans {
						for _, m := range cl.members {
							if m.spy && m.player != nil && uint32(m.player.ID) == act.Target {
								exposedName, what = m.name, "espião"
								exposed = removeMemberLocked(cl, m)
								break
							}
						}
						if what != "" {
							break
						}
					}
				}
			}
			if c != nil {
				for _, m := range c.members {
					members = append(members, m.conn)
				}
			}
			members = append(members, conn)
		} else if c != nil {
			if act.Target != 0 { // someone wearing our tag
				if o := activeOverrideLocked(game.ID(act.Target)); o != nil && o.kind == "disguise" && o.clanID == c.id {
					exposed, exposedName, what = o.player, playerDisplayName(o.player), "tag falsa"
					delete(tagOverrides, game.ID(act.Target))
				}
			} else { // a member of ours
				for _, m := range c.members {
					if m.key == act.Member && m.spy && m != c.owner {
						exposedName, what = m.name, "espião"
						exposed = removeMemberLocked(c, m)
						break
					}
				}
			}
			for _, m := range c.members {
				members = append(members, m.conn)
			}
		}
		clanMu.Unlock()
		if what == "" {
			sendNotice(conn, "Nada suspeito: essa pessoa é confiável (ou não é do clã).")
			return
		}
		game.GrantPower(player, clanUnmaskReward)
		sendResourceUpdate(player)
		if exposed != nil {
			broadcastClanTag(exposed)
			if what == "espião" {
				sendNotice(exposed.Conn, "Você foi desmascarado e expulso do clã!")
			}
		}
		text := fmt.Sprintf("🕵 %s foi desmascarado (%s)! +%d Aura para quem descobriu.", exposedName, what, clanUnmaskReward)
		for _, cn := range members {
			sendNotice(cn, text)
		}
		refreshAllClanStates()

	case "betray":
		clanMu.Lock()
		c := clanByConn[conn]
		self := memberByConn[conn]
		var target *clanMember
		if c != nil && self != nil && self.spy {
			for _, m := range c.members {
				if m.key == act.Member && m != self {
					target = m
					break
				}
			}
		}
		clanMu.Unlock()
		if target == nil {
			sendNotice(conn, "Só um espião pode trair, e precisa escolher um alvo do clã.")
			return
		}
		if !clanSpendAura(conn, player, clanStrikeCost) {
			return
		}
		clanMu.Lock()
		c = clanByConn[conn]
		self = memberByConn[conn]
		if c == nil || self == nil {
			clanMu.Unlock()
			return
		}
		clanName := c.name
		victim := target.player
		victimName := target.name
		removeMemberLocked(c, self)
		tagOverrides[player.ID] = &tagOverride{player: player, tag: "TRAIDOR", kind: "traitor", until: time.Now().Add(clanTraitorFor)}
		clanMu.Unlock()
		killed := game.BetrayalStrike(player, victim)
		broadcastClanTag(player)
		refreshAllClanStates()
		line := fmt.Sprintf("☠ %s traiu o clã [%s]!", playerDisplayName(player), clanName)
		if killed {
			line = fmt.Sprintf("☠ %s traiu o clã [%s] e destruiu o comandante de %s!", playerDisplayName(player), clanName, victimName)
		}
		broadcastNotice(line)
	}
}
