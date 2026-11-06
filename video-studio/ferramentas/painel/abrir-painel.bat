@echo off
rem Abre o painel do Sistema de Conteudo em http://localhost:4321
cd /d "%~dp0..\.."
start "" http://localhost:4321
node ferramentas\painel\servidor.mjs
