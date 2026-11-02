const rank = require("./rank");
const novidade = require("./novidade");
const perfil = require("./perfil");
const jogar = require("./jogar");
const avisos = require("./avisos");
const doei = require("./doei");

const commands = [rank, novidade, perfil, jogar, avisos.dm, avisos.admin, doei];
const commandMap = new Map(commands.map((cmd) => [cmd.data.name, cmd]));

module.exports = { commands, commandMap, novidade };
