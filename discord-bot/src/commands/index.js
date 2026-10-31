const rank = require("./rank");
const novidade = require("./novidade");

const commands = [rank, novidade];
const commandMap = new Map(commands.map((cmd) => [cmd.data.name, cmd]));

module.exports = { commands, commandMap, novidade };
