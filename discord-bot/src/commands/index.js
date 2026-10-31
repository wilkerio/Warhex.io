const rank = require("./rank");
const novidade = require("./novidade");
const perfil = require("./perfil");

const commands = [rank, novidade, perfil];
const commandMap = new Map(commands.map((cmd) => [cmd.data.name, cmd]));

module.exports = { commands, commandMap, novidade };
