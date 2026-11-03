package network

import (
	"encoding/json"
	"log"
	"server/game"
	"strings"
	"sync"
	"time"
	"unicode/utf8"

	"github.com/gorilla/websocket"
)

// Clans live in memory for the current server run. A clan is created by a player (the owner),
// others ask to join and the owner accepts, up to clanMaxMembers. Clanmates cannot damage each other
// (game.CanPlayersInteract) and share a private chat. Membership is tied to the websocket connection,
// so dying and rejoining keeps the player in the clan.

const (
	clanMaxMembers   = 10
	clanNameMin      = 2
	clanNameMax      = 6
	clanChatMaxRunes = 100
	clanChatCooldown = 400 * time.Millisecond
)

type clanMember struct {
	key    uint32
	conn   *websocket.Conn
	player *game.Player
	name   string
	spy    bool // slipped in with Aura; the clan does not know
}

type clan struct {
	id       uint32
	name     string
	owner    *clanMember
	members  []*clanMember // join order, oldest first
	requests []*clanMember
}

var (
	clanMu        sync.Mutex
	clans         = map[uint32]*clan{}
	clanByConn    = map[*websocket.Conn]*clan{}
	memberByConn  = map[*websocket.Conn]*clanMember{}
	pendingByConn = map[*websocket.Conn]uint32{} // conn -> clan id it asked to join
	lastClanChat  = map[*websocket.Conn]time.Time{}
	nextClanID    uint32
	nextMemberID  uint32
)

type clanAction struct {
	Action string `json:"a"`
	Name   string `json:"n"`
	ID     uint32 `json:"id"`
	Member uint32 `json:"m"`
	Text   string `json:"t"`
	Target uint32 `json:"p"` // a player id (unmask)
}

type clanMemberView struct {
	Key   uint32 `json:"m"`
	Name  string `json:"name"`
	Owner bool   `json:"owner,omitempty"`
}

type clanMineView struct {
	ID       uint32           `json:"id"`
	Name     string           `json:"name"`
	IsOwner  bool             `json:"owner"`
	Spy      bool             `json:"spy,omitempty"` // you are a hidden spy here
	Members  []clanMemberView `json:"members"`
	Requests []clanMemberView `json:"requests,omitempty"`
}

type clanListView struct {
	ID    uint32 `json:"id"`
	Name  string `json:"name"`
	Count int    `json:"n"`
}

type clanStateView struct {
	Me      *clanMineView  `json:"me"`
	List    []clanListView `json:"list"`
	Pending uint32         `json:"pending,omitempty"`
}

// clanNameOfConn is the name of the clan a connection belongs to ("" = none).
func clanNameOfConn(conn *websocket.Conn) string {
	clanMu.Lock()
	defer clanMu.Unlock()
	if c := clanByConn[conn]; c != nil {
		return c.name
	}
	return ""
}

func playerDisplayName(p *game.Player) string {
	if p == nil {
		return ""
	}
	return strings.TrimRight(string(p.Name[:]), "\x00")
}

// cleanClanName keeps letters and digits only and enforces the length limits.
func cleanClanName(raw string) (string, bool) {
	var b strings.Builder
	for _, r := range strings.TrimSpace(raw) {
		if (r >= 'a' && r <= 'z') || (r >= 'A' && r <= 'Z') || (r >= '0' && r <= '9') {
			b.WriteRune(r)
		}
	}
	name := b.String()
	if len(name) < clanNameMin || len(name) > clanNameMax {
		return "", false
	}
	return name, true
}

func handleClientClan(conn *websocket.Conn, payload []byte) {
	if len(payload) == 0 || len(payload) > 400 || !utf8.Valid(payload) {
		return
	}
	var act clanAction
	if err := json.Unmarshal(payload, &act); err != nil {
		return
	}
	player, ok := game.GetPlayerByConn(conn)
	if !ok || player.IsBot {
		return
	}

	switch act.Action {
	case "list":
		sendClanState(conn)
		return
	case "chat":
		clanChat(conn, player, act.Text)
		return
	case "disguise", "infiltrate", "unmask", "betray":
		clanIntrigue(conn, player, act)
		return
	}

	var tagChanges []*game.Player // players whose tag must be re-broadcast
	var untagged []game.ID
	changed := false

	clanMu.Lock()
	switch act.Action {
	case "create":
		if clanByConn[conn] != nil {
			break
		}
		name, valid := cleanClanName(act.Name)
		if !valid {
			break
		}
		for _, c := range clans {
			if strings.EqualFold(c.name, name) {
				valid = false
				break
			}
		}
		if !valid {
			break
		}
		dropPendingLocked(conn)
		nextClanID++
		nextMemberID++
		m := &clanMember{key: nextMemberID, conn: conn, player: player, name: playerDisplayName(player)}
		c := &clan{id: nextClanID, name: name, owner: m, members: []*clanMember{m}}
		clans[c.id] = c
		clanByConn[conn] = c
		memberByConn[conn] = m
		player.ClanID.Store(c.id)
		tagChanges = append(tagChanges, player)
		changed = true

	case "join":
		c := clans[act.ID]
		if c == nil || clanByConn[conn] != nil || len(c.members) >= clanMaxMembers {
			break
		}
		dropPendingLocked(conn)
		nextMemberID++
		req := &clanMember{key: nextMemberID, conn: conn, player: player, name: playerDisplayName(player)}
		c.requests = append(c.requests, req)
		pendingByConn[conn] = c.id
		changed = true

	case "cancel":
		changed = dropPendingLocked(conn)

	case "accept", "reject":
		c := clanByConn[conn]
		if c == nil || c.owner.conn != conn {
			break
		}
		idx := -1
		for i, r := range c.requests {
			if r.key == act.Member {
				idx = i
				break
			}
		}
		if idx < 0 {
			break
		}
		req := c.requests[idx]
		c.requests = append(c.requests[:idx], c.requests[idx+1:]...)
		delete(pendingByConn, req.conn)
		changed = true
		if act.Action == "accept" && len(c.members) < clanMaxMembers && clanByConn[req.conn] == nil {
			// The requester may have died and rejoined since asking: use their current player.
			if cur, found := game.GetPlayerByConn(req.conn); found {
				req.player = cur
			}
			c.members = append(c.members, req)
			clanByConn[req.conn] = c
			memberByConn[req.conn] = req
			req.player.ClanID.Store(c.id)
			tagChanges = append(tagChanges, req.player)
		}

	case "kick":
		c := clanByConn[conn]
		if c == nil || c.owner.conn != conn {
			break
		}
		var target *clanMember
		for _, m := range c.members {
			if m.key == act.Member && m != c.owner {
				target = m
				break
			}
		}
		if target == nil {
			break
		}
		if p := removeMemberLocked(c, target); p != nil {
			untagged = append(untagged, p.ID)
		}
		changed = true

	case "leave":
		c := clanByConn[conn]
		if c == nil {
			break
		}
		if m := memberByConn[conn]; m != nil {
			if p := removeMemberLocked(c, m); p != nil {
				untagged = append(untagged, p.ID)
			}
			changed = true
		}
	}
	clanMu.Unlock()

	for _, p := range tagChanges {
		broadcastClanTag(p)
	}
	for _, id := range untagged {
		broadcastToAll(encodeClanTag(id, ""))
	}
	if changed {
		refreshAllClanStates()
	}
}

// dropPendingLocked removes the conn's pending join request. Caller holds clanMu.
func dropPendingLocked(conn *websocket.Conn) bool {
	id, ok := pendingByConn[conn]
	if !ok {
		return false
	}
	delete(pendingByConn, conn)
	if c := clans[id]; c != nil {
		for i, r := range c.requests {
			if r.conn == conn {
				c.requests = append(c.requests[:i], c.requests[i+1:]...)
				break
			}
		}
	}
	return true
}

// removeMemberLocked takes a member out of a clan, hands ownership to the oldest member or
// disbands an empty clan. Returns the member's player so the caller can clear the tag.
// Caller holds clanMu.
func removeMemberLocked(c *clan, m *clanMember) *game.Player {
	for i, x := range c.members {
		if x == m {
			c.members = append(c.members[:i], c.members[i+1:]...)
			break
		}
	}
	delete(clanByConn, m.conn)
	delete(memberByConn, m.conn)
	if m.player != nil {
		m.player.ClanID.Store(0)
	}
	if len(c.members) == 0 {
		for _, r := range c.requests {
			delete(pendingByConn, r.conn)
		}
		delete(clans, c.id)
	} else if c.owner == m {
		c.owner = c.members[0]
	}
	return m.player
}

// clanOnPlayerJoined re-links a (re)joining player to their clan and tells them about every tag.
func clanOnPlayerJoined(player *game.Player) {
	if player == nil || player.Conn == nil {
		return
	}
	clanMu.Lock()
	c := clanByConn[player.Conn]
	if c != nil {
		if m := memberByConn[player.Conn]; m != nil {
			m.player = player
			m.name = playerDisplayName(player)
		}
		player.ClanID.Store(c.id)
	}
	tags := make([][]byte, 0, 16)
	for id, o := range tagOverrides {
		if activeOverrideLocked(id) != nil && o.player != player {
			tags = append(tags, encodeClanTag(id, o.tag))
		}
	}
	for _, cl := range clans {
		for _, m := range cl.members {
			if m.player != nil && m.player != player {
				tags = append(tags, encodeClanTag(m.player.ID, cl.name))
			}
		}
	}
	clanMu.Unlock()

	for _, t := range tags {
		sendToClient(player.Conn, t, nil)
	}
	if c != nil {
		broadcastClanTag(player)
	}
	sendClanState(player.Conn)
}

// clanOnConnClosed removes a disconnected player from their clan and any pending request.
func clanOnConnClosed(conn *websocket.Conn) {
	if conn == nil {
		return
	}
	var untag game.ID
	hadTag := false
	changed := false

	clanMu.Lock()
	delete(lastClanChat, conn)
	if dropPendingLocked(conn) {
		changed = true
	}
	if c := clanByConn[conn]; c != nil {
		if m := memberByConn[conn]; m != nil {
			if p := removeMemberLocked(c, m); p != nil {
				untag, hadTag = p.ID, true
			}
			changed = true
		}
	}
	clanMu.Unlock()

	if hadTag {
		broadcastToAll(encodeClanTag(untag, ""))
	}
	if changed {
		refreshAllClanStates()
	}
}

func clanChat(conn *websocket.Conn, player *game.Player, text string) {
	text = strings.TrimSpace(text)
	if text == "" || hasDisallowedControlChars(text) {
		return
	}
	if r := []rune(text); len(r) > clanChatMaxRunes {
		text = string(r[:clanChatMaxRunes])
	}

	clanMu.Lock()
	c := clanByConn[conn]
	if c == nil {
		clanMu.Unlock()
		return
	}
	now := time.Now()
	if now.Sub(lastClanChat[conn]) < clanChatCooldown {
		clanMu.Unlock()
		return
	}
	lastClanChat[conn] = now
	conns := make([]*websocket.Conn, 0, len(c.members))
	for _, m := range c.members {
		conns = append(conns, m.conn)
	}
	clanMu.Unlock()

	body, err := json.Marshal(map[string]any{"id": player.ID, "name": playerDisplayName(player), "t": text})
	if err != nil {
		return
	}
	msg := EncodeMessage(Message{Type: MessageTypeClanChat, Payload: body})
	for _, cn := range conns {
		sendToClient(cn, msg, nil)
	}
}

func encodeClanTag(id game.ID, tag string) []byte {
	body, _ := json.Marshal(map[string]any{"id": id, "tag": tag})
	return EncodeMessage(Message{Type: MessageTypeClanTag, Payload: body})
}

func broadcastClanTag(player *game.Player) {
	if player == nil {
		return
	}
	clanMu.Lock()
	tag := ""
	if o := activeOverrideLocked(player.ID); o != nil {
		tag = o.tag // fake tag or traitor mark
	} else if c := clans[player.ClanID.Load()]; c != nil {
		tag = c.name
	}
	clanMu.Unlock()
	broadcastToAll(encodeClanTag(player.ID, tag))
}

// buildClanStateLocked builds the private view of one connection. Caller holds clanMu.
func buildClanStateLocked(conn *websocket.Conn) []byte {
	state := clanStateView{List: make([]clanListView, 0, len(clans)), Pending: pendingByConn[conn]}
	for _, c := range clans {
		state.List = append(state.List, clanListView{ID: c.id, Name: c.name, Count: len(c.members)})
	}
	if c := clanByConn[conn]; c != nil {
		mine := &clanMineView{ID: c.id, Name: c.name, IsOwner: c.owner.conn == conn}
			if self := memberByConn[conn]; self != nil {
				mine.Spy = self.spy
			}
		for _, m := range c.members {
			mine.Members = append(mine.Members, clanMemberView{Key: m.key, Name: m.name, Owner: m == c.owner})
		}
		if mine.IsOwner {
			for _, r := range c.requests {
				mine.Requests = append(mine.Requests, clanMemberView{Key: r.key, Name: r.name})
			}
		}
		state.Me = mine
	}
	body, err := json.Marshal(state)
	if err != nil {
		log.Printf("clan: state encode failed: %v", err)
		return nil
	}
	return EncodeMessage(Message{Type: MessageTypeClanState, Payload: body})
}

func sendClanState(conn *websocket.Conn) {
	if conn == nil {
		return
	}
	clanMu.Lock()
	msg := buildClanStateLocked(conn)
	clanMu.Unlock()
	if msg != nil {
		sendToClient(conn, msg, nil)
	}
}

// refreshAllClanStates pushes every connected human the current list of clans and their own clan.
func refreshAllClanStates() {
	game.State.RLock()
	conns := make([]*websocket.Conn, 0, len(game.State.Players))
	for _, p := range game.State.Players {
		if p != nil && p.Conn != nil && !p.IsBot && !p.IsMarkedForRemoval() {
			conns = append(conns, p.Conn)
		}
	}
	game.State.RUnlock()

	for _, cn := range conns {
		sendClanState(cn)
	}
}
