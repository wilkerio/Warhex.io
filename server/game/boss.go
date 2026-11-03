package game

import (
	"strconv"
	"fmt"
	"log"
	"math"
	"os"
	"sort"
	"strings"
	"time"
)

// World bosses: three fortified bases that are always on the map, one of each temperament.
// Each boss shows up with its base assembling piece by piece (instead of popping in), and when it is
// slain it comes back the same way after a while. A core is shielded while any of its shield
// generators is alive, so brute force on the core does almost nothing: players have to take the
// generators down first. Under half health the boss rebuilds generators on a timer, so the core has
// to be finished quickly after the shield falls. Killing one pays out boss points (Load Base).

const (
	bossShieldGenerators = 3
	bossRespawnDelay     = 10 * time.Minute
	bossAssemblyStep     = 90 * time.Millisecond // one piece appears every step while it assembles
	// The base is free at spawn, but rebuilding spends the boss's own power
	bossRebuildCost     = 1500
	bossRemountCostMult = 2 // pieces cost double when the boss rebuilds them
	BossPointsStart     = 2
	BossPointsMax       = 9
	BossAssistMinDamage = 300 // core damage needed to share in the prize without the last hit
	BossKillPowerBonus  = 1000 // per reward point of the boss
)

// OnBossKill is set by the network package: it saves the kill and tells every client.
// OnBossPoints is called after a helper gets boss points, so the network package can save the wallet.
var OnBossPoints func(*Player)

var OnBossKill func(killer *Player)

type bossLayoutSlot struct {
	buildingType BuildingType
	variant      BuildingVariant
	hpMult       uint16 // building health multiplier
	position     PositionFloat
}

// bossKind describes one of the three bosses.
//
//	cold: a thick, patient fortress (two wall rings, sturdy turrets, huge shield, slow to crack)
//	warm: balanced
//	hot:  a glass cannon (one wall ring, fast turrets, spikes), rebuilds fast but breaks easier
type bossKind struct {
	name         string
	coreHealth   uint16
	shieldDiv    int32 // core damage is divided by this while a shield generator stands
	wallHP       uint16
	turretHP     uint16
	genHP        uint16
	secondWalls  bool
	spikeEvery   int // every Nth wall is a spike (0 = none)
	turrets      []BuildingVariant
	coreTurrets  bool // turrets in the free slots of the core ring
	startPower   uint16
	powerPerSec  uint16
	remountEvery time.Duration
	regenEvery   time.Duration // between shield generator rebuilds in phase 2
	reward       uint8         // boss points paid out when it is slain
	startDelay   time.Duration
	color        []byte // RGB of the whole fortress
}

var bossKinds = []bossKind{
	{"❄ GLACIUS", 30000, 20, 4, 4, 12, true, 8, []BuildingVariant{HEAVY_TURRET, RANGED_TURRET, TWIN_TURRET}, true, 4000, 20, 3 * time.Second, 40 * time.Second, 4, 3 * time.Second, []byte{70, 190, 255}},
	{"☀ SOLARIS", 24000, 15, 3, 3, 10, true, 5, []BuildingVariant{GATLING_TURRET, HEAVY_TURRET, RANGED_TURRET}, true, 3000, 15, 3 * time.Second, 40 * time.Second, 3, 5 * time.Second, []byte{255, 170, 50}},
	{"🔥 PYROS", 18000, 12, 2, 3, 8, false, 4, []BuildingVariant{RAPID_TURRET, GATLING_TURRET, RAGE_TURRET}, true, 3000, 30, 2 * time.Second, 25 * time.Second, 2, 7 * time.Second, []byte{255, 70, 60}},
}

func bossEnabled() bool {
	return strings.ToLower(strings.TrimSpace(os.Getenv("BOSS_ENABLED"))) != "false"
}

func polar(base *Base, radius float64, deg float64) PositionFloat {
	angle := deg * math.Pi / 180
	return PositionFloat{
		X: float32(base.Position.X) + float32(math.Cos(angle)*radius),
		Y: float32(base.Position.Y) + float32(math.Sin(angle)*radius),
	}
}

// pairClearance is the smallest centre-to-centre distance at which two buildings never overlap,
// measured on the real collision polygons over many rotations (the polygons are a little bigger
// than the nominal building size).
func pairClearance(a BuildingType, b BuildingType) float64 {
	worst := 0.0
	for deg := 0; deg < 360; deg += 6 {
		pa, okA := GetBuildingPolygon(a)
		if !okA {
			return 0
		}
		pa.SetCenter(PositionFloat{})
		pa.SetRotation(float64(deg) * math.Pi / 180)
		lo, hi := 0.0, 300.0
		for it := 0; it < 24; it++ {
			mid := (lo + hi) / 2
			pb, okB := GetBuildingPolygon(b)
			if !okB {
				return 0
			}
			pb.SetCenter(PositionFloat{X: float32(mid)})
			pb.SetRotation(float64(deg+17) * math.Pi / 180)
			if DoPolygonsIntersect(pa, pb) {
				lo = mid
			} else {
				hi = mid
			}
		}
		worst = math.Max(worst, hi)
	}
	return worst + 0.5
}

// ringCapacity is the most buildings that fit side by side on a ring: chord(n) = 2*r*sin(pi/n)
// must be at least the clearance, so n = floor(pi / asin(clearance / 2r)).
func ringCapacity(ringRadius float64, clearance float64) int {
	ratio := clearance / (2 * ringRadius)
	if ratio >= 1 {
		return 0
	}
	return int(math.Floor(math.Pi / math.Asin(ratio)))
}

// packedRing fills a whole ring with n evenly spaced slots (no gaps).
func packedRing(base *Base, radius float64, n int, offsetDeg float64, pick func(i int) bossLayoutSlot) []bossLayoutSlot {
	slots := make([]bossLayoutSlot, 0, n)
	for i := 0; i < n; i++ {
		slot := pick(i)
		slot.position = polar(base, radius, offsetDeg+360*float64(i)/float64(n))
		slots = append(slots, slot)
	}
	return slots
}

// Fortress layout: four fully packed rings, outside in. Every radius and every count comes from
// the measured collision clearances, so each ring is as full as geometry allows and the rings
// touch without overlapping.
//
//	ring 1  outer walls     boulder, every 5th one a spike
//	ring 2  turret ring     gatling / heavy / rage / twin, all packed
//	ring 3  inner walls     boulder, every 5th one a spike
//	ring 4  core ring       3 shield generators, the rest rage turrets
//
// The shield generators sit on the innermost ring, behind two wall rings and a full turret ring:
// with any of them alive the core is nearly immune, so the way in goes through every layer.
func bossLayout(base *Base, lvl bossKind) (generators []bossLayoutSlot, rest []bossLayoutSlot) {
	wallWall := pairClearance(WALL, WALL)
	wallTurret := pairClearance(WALL, SIMPLE_TURRET)
	turretTurret := pairClearance(SIMPLE_TURRET, SIMPLE_TURRET)
	wallGen := pairClearance(WALL, GENERATOR)
	genGen := pairClearance(GENERATOR, GENERATOR)
	genTurret := pairClearance(GENERATOR, SIMPLE_TURRET)

	wallR1 := float64(PLAYER_MAX_BUILDING_RADIUS + WALL_OUTER_RING_OFFSET)
	// Turrets must stay inside the white helper ring (same limit the placement handler enforces)
	turretMax := float64(PLAYER_MAX_BUILDING_RADIUS+WALL_OUTER_RING_OFFSET-GetBuildingSize(WALL)-GetBuildingSize(SIMPLE_TURRET)) - 4
	turretR := math.Min(wallR1-wallTurret, turretMax)
	wallR2 := turretR - wallTurret
	genMin := float64(PLAYER_MIN_BUILDING_RADIUS + GetBuildingSize(GENERATOR) - 1)
	coreR := math.Max(genMin, turretR-genTurret)
	if lvl.secondWalls {
		coreR = math.Max(genMin, wallR2-wallGen)
	}

	wallPick := func(i int) bossLayoutSlot {
		if lvl.spikeEvery > 0 && i%lvl.spikeEvery == 0 {
			return bossLayoutSlot{buildingType: WALL, variant: SPIKE, hpMult: lvl.wallHP}
		}
		return bossLayoutSlot{buildingType: WALL, variant: BOULDER, hpMult: lvl.wallHP}
	}

	rest = append(rest, packedRing(base, wallR1, ringCapacity(wallR1, wallWall), 0, wallPick)...)
	rest = append(rest, packedRing(base, turretR, ringCapacity(turretR, turretTurret), 0, func(i int) bossLayoutSlot {
		return bossLayoutSlot{buildingType: SIMPLE_TURRET, variant: lvl.turrets[i%len(lvl.turrets)], hpMult: lvl.turretHP}
	})...)
	if lvl.secondWalls {
		rest = append(rest, packedRing(base, wallR2, ringCapacity(wallR2, wallWall), 3, wallPick)...)
	}

	// Core ring: three shield generators spread evenly, turrets (level 2+) in the free slots
	coreCap := ringCapacity(coreR, math.Max(genGen, genTurret))
	every := coreCap / bossShieldGenerators
	if every < 1 {
		every = 1
	}
	coreSlots := packedRing(base, coreR, coreCap, 0, func(i int) bossLayoutSlot {
		if i%every == 0 && i/every < bossShieldGenerators {
			return bossLayoutSlot{buildingType: GENERATOR, variant: BASIC_BUILDING, hpMult: lvl.genHP}
		}
		if lvl.coreTurrets {
			return bossLayoutSlot{buildingType: SIMPLE_TURRET, variant: RAGE_TURRET, hpMult: lvl.turretHP}
		}
		return bossLayoutSlot{} // empty: skipped below
	})
	for _, slot := range coreSlots {
		switch {
		case slot.buildingType == GENERATOR:
			generators = append(generators, slot)
		case slot.hpMult > 0:
			rest = append(rest, slot)
		}
	}
	log.Printf("%s layout: wall ring %.0f, turret ring %.0f, core ring %.0f (%d generators, second wall ring: %t)",
		lvl.name, wallR1, turretR, coreR, len(generators), lvl.secondWalls)
	return generators, rest
}

func placeBossBuilding(base *Base, slot bossLayoutSlot) (*Building, bool) {
	if !base.CheckBuildingCollision(slot.buildingType, slot.position, 0) {
		return nil, false
	}
	building, ok := base.AddBuilding(slot.buildingType, slot.position, 0)
	if !ok || building == nil {
		return nil, false
	}
	TriggerBuildingPlacedEvent(base, building)

	if owner, ok := base.Owner.(*Player); ok && slot.variant != BASIC_BUILDING {
		forceUpgradeBuildingVariant(owner, building, slot.variant)
	}
	// Tougher than anything a player can build, so every piece takes real effort to break
	if slot.hpMult > 1 {
		building.Health.Lock()
		if uint32(building.Health.Max)*uint32(slot.hpMult) <= 65535 {
			building.Health.Max *= slot.hpMult
		} else {
			building.Health.Max = 65535
		}
		building.Health.Current = building.Health.Max
		building.Health.Unlock()
	}
	return building, true
}

func spawnBoss(kind bossKind) (*Player, []bossLayoutSlot, []bossLayoutSlot, bool) {
	player, ok := AddPlayer(nil, PERMISSION_NONE, []byte(kind.name), kind.color, 0, "")
	if !ok || player == nil {
		return nil, nil, nil, false
	}
	player.IsBoss = true
	player.BossShieldDiv = kind.shieldDiv
	player.BossReward = kind.reward
	player.SetGroupUnits(false)

	base := player.Base
	base.Health.Lock()
	base.Health.Max = kind.coreHealth
	base.Health.Current = kind.coreHealth
	base.Health.Unlock()

	// Announce the boss before its buildings so clients know the owner when they arrive
	TriggerPlayerJoinedEvent(player)

	generators, rest := bossLayout(base, kind)

	// Assemble from the core outwards, one piece at a time: the base builds itself in front of
	// the players. The boss keeps its spawn protection until it is finished.
	all := append(append([]bossLayoutSlot{}, generators...), rest...)
	centre := PositionFloat{X: float32(base.Position.X), Y: float32(base.Position.Y)}
	distance := func(slot bossLayoutSlot) float64 {
		return math.Hypot(float64(slot.position.X-centre.X), float64(slot.position.Y-centre.Y))
	}
	sort.SliceStable(all, func(i, j int) bool { return distance(all[i]) < distance(all[j]) })

	placed, skipped := 0, 0
	for _, slot := range all {
		if player.IsMarkedForRemoval() {
			return nil, nil, nil, false
		}
		building, ok := placeBossBuilding(base, slot)
		if !ok {
			skipped++
			log.Printf("Boss slot skipped: type=%d variant=%d dx=%.0f dy=%.0f", slot.buildingType, slot.variant,
				slot.position.X-centre.X, slot.position.Y-centre.Y)
			continue
		}
		placed++
		if slot.variant != BASIC_BUILDING {
			TriggerBuildingsUpgradedEvent(base, []ID{building.ID})
		}
		time.Sleep(bossAssemblyStep)
	}

	player.Lock()
	player.HasSpawnProtection = false
	player.Unlock()

	// Starts with a power reserve; the base itself cost nothing
	player.Resources.Power.Lock()
	player.Resources.Power.Current = kind.startPower
	player.Resources.Power.Unlock()

	// Rebuild order for the remount: turrets before walls
	sort.SliceStable(rest, func(i, j int) bool {
		return rest[i].buildingType == SIMPLE_TURRET && rest[j].buildingType != SIMPLE_TURRET
	})
	log.Printf("%s assembled (id=%d, buildings=%d, skipped=%d)", kind.name, player.ID, placed, skipped)
	return player, generators, rest, true
}

func bossSay(player *Player, text string) {
	if player == nil {
		return
	}
	TriggerChatMessageEvent(player.ID, []byte(text))
}

func countBossShieldGenerators(player *Player, generators []bossLayoutSlot) int {
	player.Base.RLock()
	defer player.Base.RUnlock()
	alive := 0
	for _, slot := range generators {
		for _, building := range player.Base.Buildings {
			if building == nil || building.IsMarkedForRemoval() || building.Type != GENERATOR {
				continue
			}
			dx := building.Position.X - slot.position.X
			dy := building.Position.Y - slot.position.Y
			if dx*dx+dy*dy < 20*20 {
				alive++
				break
			}
		}
	}
	return alive
}

func bossSlotOccupied(player *Player, slot bossLayoutSlot) bool {
	player.Base.RLock()
	defer player.Base.RUnlock()
	for _, building := range player.Base.Buildings {
		if building == nil || building.IsMarkedForRemoval() || building.Type != slot.buildingType {
			continue
		}
		dx := building.Position.X - slot.position.X
		dy := building.Position.Y - slot.position.Y
		if dx*dx+dy*dy < 20*20 {
			return true
		}
	}
	return false
}

// bossRemountOne rebuilds the first missing piece (turrets before walls) and pays for it with the
// boss's own power, at a multiple of the normal price. Returns false when nothing was rebuilt.
func bossRemountOne(boss *Player, rest []bossLayoutSlot, outOfPower *bool) bool {
	for _, slot := range rest {
		if bossSlotOccupied(boss, slot) {
			continue
		}
		cost, _ := GetBuildingCost(slot.buildingType, slot.variant)
		if cost == 0 {
			cost = 100
		}
		cost *= bossRemountCostMult
		if !boss.SpendPower(cost) {
			*outOfPower = true
			return false
		}
		building, ok := placeBossBuilding(boss.Base, slot)
		if !ok {
			boss.RefundPower(cost)
			continue
		}
		if slot.variant != BASIC_BUILDING {
			TriggerBuildingsUpgradedEvent(boss.Base, []ID{building.ID})
		}
		return true
	}
	return false
}

// startBossController starts the three bosses, each in its own loop.
func startBossController() {
	if !bossEnabled() {
		log.Println("Boss disabled (BOSS_ENABLED=false)")
		return
	}
	for _, kind := range bossKinds {
		go runBoss(kind)
	}
}

func runBoss(kind bossKind) {
	defer func() {
		if recovered := recover(); recovered != nil {
			log.Printf("%s controller panic recovered: %v", kind.name, recovered)
			time.Sleep(5 * time.Second)
			go runBoss(kind)
		}
	}()

	startDelay := kind.startDelay
	// BOSS_START_DELAY (seconds) pushes the first spawn back, handy to watch the announcement after joining.
	if extra, err := strconv.Atoi(strings.TrimSpace(os.Getenv("BOSS_START_DELAY"))); err == nil && extra > 0 {
		startDelay += time.Duration(extra) * time.Second
	}
	nextSpawnAt := time.Now().Add(startDelay)
	var boss *Player
	var generators, rest []bossLayoutSlot
	var lastRemountAt, lastRegenAt, lastNoPowerSayAt time.Time
	shieldWasUp := false
	phase2Announced := false

	ticker := time.NewTicker(time.Second)
	defer ticker.Stop()
	for range ticker.C {
		if Status != Running {
			continue
		}

		if boss != nil && boss.IsMarkedForRemoval() {
			log.Printf("%s defeated, it comes back in %s", kind.name, bossRespawnDelay)
			boss = nil
			nextSpawnAt = time.Now().Add(bossRespawnDelay)
		}

		if boss == nil {
			if time.Now().Before(nextSpawnAt) {
				continue
			}
			spawned, slots, restSlots, ok := spawnBoss(kind)
			if !ok {
				log.Printf("%s spawn failed, retrying in 10s", kind.name)
				nextSpawnAt = time.Now().Add(10 * time.Second)
				continue
			}
			boss, generators, rest = spawned, slots, restSlots
			boss.BossShieldAlive.Store(int32(countBossShieldGenerators(boss, generators)))
			shieldWasUp = boss.BossShieldAlive.Load() > 0
			phase2Announced = false
			lastRegenAt = time.Now()
			bossSay(boss, fmt.Sprintf("%s is awake. Break the shield generators first.", kind.name))
			continue
		}

		boss.Resources.Power.Increment(kind.powerPerSec)

		// Remount: put back one destroyed turret or wall every few seconds, as long as it can pay
		if time.Since(lastRemountAt) >= kind.remountEvery {
			lastRemountAt = time.Now()
			outOfPower := false
			bossRemountOne(boss, rest, &outOfPower)
			if outOfPower && time.Since(lastNoPowerSayAt) > 30*time.Second {
				lastNoPowerSayAt = time.Now()
				bossSay(boss, kind.name+" is out of aura. It cannot rebuild yet.")
			}
		}
		alive := countBossShieldGenerators(boss, generators)
		boss.BossShieldAlive.Store(int32(alive))

		if shieldWasUp && alive == 0 {
			bossSay(boss, "Shield down! Hit the core now!")
		}
		shieldWasUp = alive > 0

		boss.Base.Health.RLock()
		ratio := float32(boss.Base.Health.Current) / float32(boss.Base.Health.Max)
		boss.Base.Health.RUnlock()

		regenEvery := kind.regenEvery
		if ratio < 0.25 {
			regenEvery /= 2 // last stand: the shield comes back twice as fast
		}
		if ratio < 0.5 {
			if !phase2Announced {
				phase2Announced = true
				bossSay(boss, "You will not finish me. I rebuild my shield.")
			}
			// Phase 2: one destroyed generator comes back on a timer, so finish the core quickly
			if alive < len(generators) && time.Since(lastRegenAt) >= regenEvery {
				for _, slot := range generators {
					if countBossShieldGenerators(boss, []bossLayoutSlot{slot}) == 0 {
						if !boss.SpendPower(bossRebuildCost) {
							if time.Since(lastNoPowerSayAt) > 30*time.Second {
								lastNoPowerSayAt = time.Now()
								bossSay(boss, kind.name+" is out of aura. It cannot rebuild the shield yet.")
							}
							break
						}
						if _, ok := placeBossBuilding(boss.Base, slot); ok {
							lastRegenAt = time.Now()
							bossSay(boss, fmt.Sprintf("Shield generator %d/%d back online.", alive+1, len(generators)))
						} else {
							boss.RefundPower(bossRebuildCost)
						}
						break
					}
				}
			}
		}
	}
}

// awardBossKill pays out when the victim is a boss. Called next to the normal kill rewards.
func awardBossKill(killer *Player, victim *Player) {
	if killer == nil || victim == nil || !victim.IsBoss || killer.IsBoss {
		return
	}
	// Prizes: boss points (Load Base), a full repair's worth of repair points, a power bonus and
	// the Boss Slayer buff (+20% power for 10 minutes, shown as a badge on the HUD). The harder
	// the boss, the bigger the prize.
	reward := victim.BossReward
	if reward < 1 {
		reward = 1
	}
	// Every boss pays boss points (its reward) plus a perk of its own, keyed by reward:
	//	4 (cold): the all-rounder, 5 repair points and 4000 power
	//	3 (warm): a stock of repairs, 15 repair points and 1500 power
	//	2 (hot):  a power burst, 5 repair points and 8000 power
	repairPoints := RepairCostPoints
	powerBonus := uint16(BossKillPowerBonus) * uint16(reward)
	switch reward {
	case 3:
		repairPoints = RepairPointsMax
		powerBonus = 1500
	case 2:
		powerBonus = 8000
	}
	// Hidden line for a flawless kill: the slayer never lost a single building
	if killer.BuildingsLost.Load() == 0 {
		bossSay(victim, bossFlawlessLine(victim.Name[:]))
		if OnEasterEgg != nil {
			upper := strings.ToUpper(string(victim.Name[:]))
			for _, key := range []string{"glacius", "solaris", "pyros"} {
				if strings.Contains(upper, strings.ToUpper(key)) {
					OnEasterEgg("boss:flawless:"+key, strings.TrimSpace(strings.Trim(string(killer.Name[:]), string(rune(0)))))
				}
			}
		}
	}
	killer.AwardBossPoints(reward)
	if IsBossSunday() {
		killer.AwardBossPoints(reward) // Sunday of the Boss: double boss points
	}
	killer.AwardRepairPoints(repairPoints)
	killer.Resources.Power.Increment(powerBonus)
	killer.SetBossSlayer()
	killer.AddBossKill()
	if !killer.IsBot {
		TriggerResourceUpdateEvent(killer)
	}
	// Everyone else who really hurt the boss gets one boss point for the assist.
	for helper, damage := range victim.bossContributors() {
		if helper == killer || damage < BossAssistMinDamage || helper.IsMarkedForRemoval() {
			continue
		}
		helper.AwardBossPoints(1)
		if IsBossSunday() {
			helper.AwardBossPoints(1)
		}
		TriggerResourceUpdateEvent(helper)
		if OnBossPoints != nil {
			go OnBossPoints(helper)
		}
		TriggerChatMessageEvent(victim.ID, []byte(fmt.Sprintf("%s helped bring down %s: +1 boss point.", getPlayerName(helper), getPlayerName(victim))))
	}
	if OnBossKill != nil {
		go OnBossKill(killer) // saves the kill and broadcasts the tag (set by the network package)
	}
	TriggerChatMessageEvent(victim.ID, []byte(fmt.Sprintf("%s slayed %s: +%d boss points, +%d repair points, +%d aura. BOSS SLAYER!", getPlayerName(killer), getPlayerName(victim), reward, repairPoints, powerBonus)))
}

// bossFlawlessLine is the secret last word of a boss beaten by someone who never lost a building.
func bossFlawlessLine(rawName []byte) string {
	name := strings.ToUpper(string(rawName))
	switch {
	case strings.Contains(name, "GLACIUS"):
		return "Not one wall fell... the cold bows to you. / Nenhum muro caiu... o gelo se curva a você. / Ni un muro cayó... el frío se inclina ante ti."
	case strings.Contains(name, "SOLARIS"):
		return "Flawless. Even the sun could not burn you. / Perfeito. Nem o sol conseguiu te queimar. / Perfecto. Ni el sol pudo quemarte."
	case strings.Contains(name, "PYROS"):
		return "You walked through my fire untouched... legend. / Você atravessou meu fogo sem um arranhão... lenda. / Cruzaste mi fuego sin un rasguño... leyenda."
	}
	return "Flawless victory. / Vitória perfeita. / Victoria perfecta."
}
