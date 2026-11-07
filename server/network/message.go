package network

// Define error codes for communication errors
const (
	ErrorCodeServerFull       byte = 0
	ErrorCodeRelocateCooldown byte = 1
	ErrorCodeUnauthorizedExt  byte = 2
	ErrorCodeSessionLocked    byte = 3
)

const (
	BuildingPlacementFailGeneric        byte = 0
	BuildingPlacementFailPortalCooldown byte = 1
)

// Define message types for communication between client and server
const (
	MessageTypeJoin                   byte = 0 // Player joining message (PlayerID: 1 byte, Color: 1 byte)
	MessageTypeClientPlaceBuilding    byte = 1 // Place building message
	MessageTypeClientUpgradeBuildings byte = 2 // Upgrade building message
	MessageTypeClientDestroyBuildings byte = 3 // Destroy building message
	MessageTypeClientMoveUnits        byte = 4
	MessageTypePlayerJoined           byte = 5  // Player joined message (PlayerID: 1 byte, Color: 1 byte, Position: 4 bytes, PlayerName: variable bytes)
	MessageTypePlayerLeft             byte = 6  // Player left message (PlayerID: 1 byte)
	MessageTypeBaseHealthUpdate       byte = 7  // Player health message (PlayerID: 1 byte, Health: 1 byte)
	MessageTypeBuildingPlaced         byte = 8  // Building placed message (PlayerID: 1 byte, BuildingType: 1 byte, Position: 4 bytes)
	MessageTypeBuildingsDestroyed     byte = 9  // Building destroyed message (BuildingType: 1 byte, Position: 4 bytes)
	MessageTypeBuildingsUpgraded      byte = 10 // Building upgraded message (BuildingType: 1 byte, Position: 4 bytes)
	MessageTypeGameState              byte = 11 // Game state message (PlayerCount: 1 byte, PlayerData: variable bytes, NeutralBaseCount: 1 byte, NeutralBaseData: variable)
	MessageTypeInitalPlayerData       byte = 12 // Initial player data (Position: 4 bytes)
	MessageTypeResourceUpdate         byte = 13
	MessageTypeSpawnUnit              byte = 14
	MessageTypeUnitPositionUpdates    byte = 15
	MessageTypeRemoveUnit             byte = 16
	MessageTypeKilled                 byte = 17 // Player killed notification (sent only to the killed player)
	MessageTypeSpawnBullet            byte = 18
	MessageTypeBulletPositionUpdate   byte = 19
	MessageTypeRemoveBullet           byte = 20
	MessageTypeLeaderboardUpdate      byte = 21
	MessageTypeRemoveSpawnProtection  byte = 22
	MessageTypeKickNotification       byte = 23
	MessageTypeClientNewChatMessage   byte = 24
	MessageTypeChatMessage            byte = 25
	MessageTypeUnitHealthUpdate       byte = 26
	//? 27 is currently not used
	MessageTypeUnitSpawnBullet             byte = 28
	MessageTypeBuildingPlacementFailed     byte = 29
	MessageUnitsRotationUpdate             byte = 30
	MessageTypeClientCameraUpdate          byte = 31 //! Not used yet but already receiving updates from client
	MessageTypeInitialBulletStates         byte = 32
	MessageTypeClientRequestResync         byte = 33
	MessageTypeTurretRotationUpdate        byte = 34
	MessageTypeNeutralBaseCaptured         byte = 35
	MessageTypeClientToggleUnitSpawning    byte = 36
	MessageTypeBarrackActivationUpdate     byte = 37
	MessageTypeClientBuyRepair             byte = 38
	MessageTypeClientBuyCommander          byte = 39
	MessageTypeClientRequestSkinData       byte = 40
	MessageTypeSkinData                    byte = 41
	MessageTypePlayerInactiveWarning       byte = 42
	MessageTypePlayerActive                byte = 43
	MessageTypeClientActivity              byte = 44
	MessageTypeToggleGroupUnits            byte = 45
	MessageTypeClientSendX1Challenge       byte = 46
	MessageTypeClientX1ChallengeReply      byte = 47
	MessageTypeX1ChallengeReceived         byte = 48
	MessageTypeX1ChallengeResult           byte = 49
	MessageTypeX1DuelArenaUpdate           byte = 50
	MessageTypeClientBuyRelocateBase       byte = 51
	MessageTypeWildPortalsUpdate           byte = 52
	MessageTypeClientWatchLeaveBase        byte = 53
	MessageTypeClientSecurityAlert         byte = 54
	MessageTypeClientToggleCommanderAssist byte = 55
	MessageTypeClientRequestX1Power        byte = 56
	MessageTypeX1PowerInfo                 byte = 57
	MessageTypeClientX1ConcedeRound        byte = 58
	MessageTypeX1RoundScoreUpdate          byte = 59
	MessageTypeClientX1RoundWinResponse    byte = 60
	MessageTypeX1RoundWinRequestReceived   byte = 61
	MessageTypeX1RoundWinRequestResult     byte = 62
	MessageTypeClientX1StartCountdown      byte = 63
	MessageTypeX1StartCountdownPrompt      byte = 64
	MessageTypeClientX1StartCountdownReply byte = 65
	MessageTypeX1StartCountdownResult      byte = 66
	MessageTypeHeartbeat                   byte = 69
	MessageTypeClientSpendBossPoint        byte = 70 // Spend 1 boss point (Load Base), no payload
	MessageTypePlayerBossTag               byte = 71 // PlayerID: 1 byte, BossKills: 2 bytes, SlayerSeconds: 2 bytes
	MessageTypeClientClan                  byte = 72 // JSON action: create/join/leave/accept/reject/kick/list/chat
	MessageTypeClanState                   byte = 73 // JSON: own clan + list of clans
	MessageTypeClanChat                    byte = 74 // JSON: {id, t}
	MessageTypeClanTag                     byte = 75 // JSON: {id, tag}
	MessageTypePlayerLevel                 byte = 76 // PlayerID: 1 byte, Level: 1 byte (server -> client); client -> server: JSON {lv}
	MessageTypeClientAchievements          byte = 77 // JSON {done: [ids]}
	MessageTypeClientSetRally              byte = 78 // BarracksID: 1 byte, Set: 1 byte (1 set / 0 clear), X: int16, Y: int16
	MessageTypeBossDamage                  byte = 79 // JSON: {boss, top: [{n, d}]} damage ranking of one world boss (server -> client)
	MessageTypeSmoke                       byte = 80 // JSON {ok, n} smoke cloud for everyone, or {ok:false, wait} cooldown reply to the sender
	MessageTypeClientEgg                   byte = 81 // JSON {id}: the client triggered an easter egg
	MessageTypeDailyState                  byte = 82 // JSON: daily streak state of the account (server -> client)
	MessageTypeClientDailyEquip            byte = 83 // JSON {p}: equip a daily pack ("" = default)
	MessageTypePlayerPack                  byte = 84 // PlayerID: 1 byte, Pack index: 1 byte (0 = none)
	MessageTypeSeasonState                 byte = 85 // JSON: current season, own points, ranking, kept skins (server -> client)
	MessageTypeClientSeason                byte = 86 // no payload: ask for fresh season state
	MessageTypeEngageState                 byte = 87 // JSON: daily challenges, weekly ranking, weekend event, invite, last match gain (server -> client)
	MessageTypeClientEngage                byte = 88 // no payload: ask for fresh engagement state
	MessageTypeClientPerkEquip             byte = 90 // JSON {k, id}: equip a bullet effect (fx) or bush colour (bush)
	MessageTypePlayerFx                    byte = 91 // PlayerID: 1 byte, Effect index: 1 byte (0 = none)
	MessageTypeNotice                      byte = 92 // JSON {t}: a short text for the player (server -> client)
	MessageTypeClientInvite                byte = 89 // JSON {c}: invite code from the link the account opened
	MessageTypeLeaderboardNames            byte = 93 // JSON {"<id>": name}: names of leaderboard players (server -> client), fallback for players the client cannot see
	MessageTypeServerVersion               byte = 98
	MessageTypeRebootAlertMessage          byte = 99
	MessageTypeError                       byte = 100 // Error message type (ErrorCode: 1 byte)
	MessageTypeGameNotReady                byte = 101 // Game not ready error
)

// Message represents a communication message.
type Message struct {
	Type    byte
	Payload []byte
}
