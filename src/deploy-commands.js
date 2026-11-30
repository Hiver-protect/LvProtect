const { REST, Routes } = require('discord.js');

let isDeploying = false;
let queue = false;

function getCommandsList(client) {
    const commands = [];
    for (const cmd of client.commands.values()) {
        try {
            if (cmd?.data?.toJSON) {
                const json = cmd.data.toJSON();
                if (json.name && json.description) {
                    commands.push(json);
                }
            }
        } catch (e) {
            console.log(`⚠️ Erreur commande ${cmd?.data?.name}:`, e.message);
        }
    }
    commands.sort((a, b) => a.name.localeCompare(b.name));
    return commands;
}

module.exports = {
    name: 'deploy-commands',
    description: 'Déploiement en temps réel sans doublon',

    /**
     * Déploie instantanément les commandes sur un serveur spécifique (0 seconde de latence)
     */
    async deployToGuild(guildId, client) {
        try {
            const CLIENT_ID = process.env.CLIENT_ID || client.application?.id;
            const TOKEN = process.env.DISCORD_TOKEN;
            if (!CLIENT_ID || !TOKEN || !guildId) return;

            const commands = getCommandsList(client);
            if (!commands.length) return;

            const rest = new REST({ version: '10' }).setToken(TOKEN);
            await rest.put(
                Routes.applicationGuildCommands(CLIENT_ID, guildId),
                { body: commands }
            );
            console.log(`⚡ [Temps Réel] ${commands.length} commandes synchronisées instantanément sur la guilde ${guildId}`);
        } catch (err) {
            console.error(`❌ Erreur deployToGuild (${guildId}):`, err.message);
        }
    },

    /**
     * Déploiement global et synchronisation en direct sur tous les serveurs connectés
     */
    async execute(client) {
        if (isDeploying) {
            console.log("⏳ Déploiement déjà en cours → mise en file d'attente");
            queue = true;
            return;
        }

        isDeploying = true;

        try {
            const commands = getCommandsList(client);
            if (!commands.length) {
                console.log("❌ Aucune commande valide à déployer");
                return;
            }

            const CLIENT_ID = process.env.CLIENT_ID || client.application?.id;
            const TOKEN = process.env.DISCORD_TOKEN;
            const GUILD_ID = process.env.GUILD_ID;

            if (!CLIENT_ID || !TOKEN) {
                console.log("❌ Configuration manquante (CLIENT_ID ou DISCORD_TOKEN introuvable)");
                return;
            }

            const rest = new REST({ version: '10' }).setToken(TOKEN);
            console.log(`🚀 Synchronisation en temps réel de ${commands.length} commandes...`);

            // ==============================================================
            // 1. ÉRADICATION ABSOLUE DES DOUBLONS GLOBAUX
            // ==============================================================
            // En vidant le registre Global de Discord, il ne peut JAMAIS y avoir
            // de doublon entre les commandes Globales et les commandes de Guilde.
            try {
                await rest.put(
                    Routes.applicationCommands(CLIENT_ID),
                    { body: [] }
                );
                console.log("🧹 Registre global Discord vidé (garantie 0 doublon)");
            } catch (gErr) {
                console.log("⚠️ Nettoyage global:", gErr.message);
            }

            // ==============================================================
            // 2. DÉPLOIEMENT INSTANTANÉ SUR LES SERVEURS (TEMPS RÉEL)
            // ==============================================================
            if (GUILD_ID) {
                // Déploiement sur serveur cible prioritaire
                await rest.put(
                    Routes.applicationGuildCommands(CLIENT_ID, GUILD_ID),
                    { body: commands }
                );
                console.log(`⚡ [Temps Réel] Commandes actives immédiatement sur le serveur principal (${GUILD_ID})`);
            } else {
                // Déploiement direct sur tous les serveurs où se trouve le bot
                let guilds = [];
                try {
                    const fetched = await client.guilds.fetch();
                    guilds = Array.from(fetched.values());
                } catch {
                    guilds = Array.from(client.guilds.cache.values());
                }

                console.log(`📡 Déploiement direct sur ${guilds.length} serveur(s)...`);

                for (const guild of guilds) {
                    try {
                        await rest.put(
                            Routes.applicationGuildCommands(CLIENT_ID, guild.id),
                            { body: commands }
                        );
                        console.log(`✅ [Temps Réel] Synchronisé sur : ${guild.name || guild.id} (${guild.id})`);
                    } catch (err) {
                        console.error(`⚠️ Erreur sync sur ${guild.id}:`, err.message);
                    }
                }

                console.log("✨ Anti-doublon & Rafraîchissement en temps réel terminés avec succès !");
            }

        } catch (err) {
            console.error("❌ Erreur critique lors du déploiement :", err);
        } finally {
            isDeploying = false;
            if (queue) {
                queue = false;
                this.execute(client);
            }
        }
    }
};
