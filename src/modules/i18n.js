/**
 * @file i18n.js
 * @description Moteur d'internationalisation (i18n) multi-langue pour ShieldGuard (Français & Anglais)
 */

const { getConfig, updateConfig } = require('./guildConfig');

const translations = {
    fr: {
        common: {
            adminOnly: "❌ Seuls les membres avec la permission `Administrateur` ont accès à cette commande.",
            staffOnly: "❌ Action réservée aux membres de l'équipe de modération.",
            errorOccurred: "❌ Une erreur inattendue est survenue.",
            success: "✅ Opération réussie.",
            enabled: "Activé",
            disabled: "Désactivé",
            notSet: "Non défini",
            supportServer: "Serveur Support",
            documentation: "Documentation",
            customize: "✦ Personnaliser",
            footer: "ShieldGuard Core Security • Sécurité Maximale 24/7"
        },
        setting: {
            title: "⚙️ Configuration",
            subtitle: "ShieldGuard v10.0",
            description: "Les réglages de ShieldGuard pour ce serveur. Pour commencer, regardez **Arrivées** (captcha, anti-raid) et **Modération** (salon de logs, sanctions).\nTout changement s'applique immédiatement.",
            tabGeneral: "📁 Général",
            tabArrivals: "📁 Arrivées",
            tabProtection: "📁 Protection",
            tabModeration: "📁 Modération",
            tabUtils: "📁 Utilitaires",
            langField: "🔤 Langue",
            langValue: "Français · Langue du serveur active",
            msgCmdsField: "↳ Commandes par messages",
            permsField: "🔑 Permissions",
            permsValue: "Intégrations : commandes slash seules (Administrateur)",
            tzField: "🕒 Fuseau horaire",
            captchaField: "🛡️ Système Captcha",
            captchaActive: "🟢 Activé · Vérification obligatoire",
            roleField: "🏷️ Rôle Membre Vérifié",
            welcomeField: "👋 Salon de Bienvenue",
            leaveField: "🚪 Salon des Départs",
            antiRaidField: "🚨 Anti-Raid 24/7",
            antiLinkField: "🔗 Filtre Anti-Pub & Liens",
            antiSpamField: "📢 Anti-Spam & Phishing",
            antiBotField: "🤖 Anti-Bot Rogue & Nuke",
            honeypotField: "🍯 Pot de Miel (Honeypot)",
            logsField: "📜 Salon des Logs",
            warnsField: "⚠️ Paliers de Sanctions (Warns)",
            lockdownField: "🔒 Confinement d'urgence (Lockdown)",
            alertsField: "🛡️ Alertes Staff & Hiérarchie",
            ticketField: "🎫 Catégorie Système de Tickets",
            shieldField: "⚡ Bouclier Global 100%",
            shieldValue: "Active instantanément tous les modules au maximum de sécurité",
            deployField: "🚀 Panneau Captcha Interactif",
            deployValue: "Déployer l'embed interactif avec bouton dans un salon",
            resetField: "🔄 Réinitialisation",
            resetValue: "Restaure tous les paramètres recommandés par défaut"
        },
        honeypot: {
            title: "🍯 Pot de Miel (Honeypot)",
            activated: "Pot de Miel Configuré avec Succès !",
            activatedDesc: "Le salon est désormais sous surveillance active en tant que **Pot de Miel**.\nTout raider ou selfbot qui postera ici sera immédiatement neutralisé.",
            autoSetupSuccess: "🚀 Salon piège créé et configuré avec succès !",
            autoSetupTopic: "⚠️ Salon de surveillance ShieldGuard Honeypot. NE POSTEZ RIEN ICI sous peine de ban automatique.",
            disabled: "🍯 Pot de Miel Désactivé",
            disabledDesc: "La surveillance du salon piège a été désactivée avec succès.",
            statusTitle: "🍯 État du Système Pot de Miel (Honeypot)",
            alertTitle: "🍯 ALERTE SÉCURITÉ : Piège Pot de Miel Déclenché !",
            alertDesc: "Un raider/selfbot a envoyé un message dans le salon piège."
        },
        moderation: {
            banSuccess: "✅ Membre banni avec succès.",
            kickSuccess: "✅ Membre expulsé avec succès.",
            muteSuccess: "✅ Membre mis en sourdine avec succès.",
            unmuteSuccess: "✅ Sourdine levée avec succès.",
            warnSuccess: "✅ Avertissement enregistré.",
            purgeSuccess: "✅ Messages supprimés avec succès.",
            lockdownSuccess: "🔒 Salons verrouillés avec succès.",
            unlockSuccess: "🔓 Salons déverrouillés avec succès."
        },
        ticket: {
            panelTitle: "🎫 Centre de Support & Assistance",
            panelDesc: "Besoin d'aide, d'un renseignement ou d'un signalement ?\nCliquez sur le bouton ci-dessous pour ouvrir un ticket privé avec l'équipe.",
            openButton: "Ouvrir un ticket",
            welcomeTitle: "🎫 Ticket de Support",
            welcomeDesc: "👋 Bonjour ! Explique ta demande en détail. Un membre du staff va te répondre rapidement.",
            claimButton: "Prendre en charge",
            closeButton: "Fermer le ticket",
            logsButton: "Transcription / Logs",
            claimedBy: "🙋‍♂️ Ce ticket est désormais pris en charge par",
            closedConfirm: "🔒 Es-tu sûr de vouloir fermer ce ticket ?"
        },
        languageCmd: {
            setSuccess: "🌐 **Langue du serveur modifiée avec succès : Français !**\nL'ensemble des panneaux, alertes et messages s'affichent désormais en français.",
            currentLang: "🌐 **Langue actuelle du serveur :** `Français`"
        }
    },

    en: {
        common: {
            adminOnly: "❌ Only members with `Administrator` permission can use this command.",
            staffOnly: "❌ Action restricted to the moderation staff.",
            errorOccurred: "❌ An unexpected error occurred.",
            success: "✅ Operation completed successfully.",
            enabled: "Enabled",
            disabled: "Disabled",
            notSet: "Not set",
            supportServer: "Support Server",
            documentation: "Documentation",
            customize: "✦ Customize",
            footer: "ShieldGuard Core Security • 24/7 Maximum Protection"
        },
        setting: {
            title: "⚙️ Configuration",
            subtitle: "ShieldGuard v10.0",
            description: "Security settings for this server. To get started, check **Arrivals** (captcha, anti-raid) and **Moderation** (audit logs, sanctions).\nAll changes apply immediately.",
            tabGeneral: "📁 General",
            tabArrivals: "📁 Arrivals",
            tabProtection: "📁 Protection",
            tabModeration: "📁 Moderation",
            tabUtils: "📁 Utilities",
            langField: "🔤 Language",
            langValue: "English · Server language active",
            msgCmdsField: "↳ Text Message Commands",
            permsField: "🔑 Permissions",
            permsValue: "Integrations: native slash commands only (Administrator)",
            tzField: "🕒 Timezone",
            captchaField: "🛡️ Captcha System",
            captchaActive: "🟢 Enabled · Mandatory verification",
            roleField: "🏷️ Verified Member Role",
            welcomeField: "👋 Welcome Channel",
            leaveField: "🚪 Leave Channel",
            antiRaidField: "🚨 24/7 Anti-Raid Shield",
            antiLinkField: "🔗 Anti-Invite & Link Filter",
            antiSpamField: "📢 Anti-Spam & Phishing",
            antiBotField: "🤖 Anti-Bot Rogue & Nuke",
            honeypotField: "🍯 Honeypot Trap Channel",
            logsField: "📜 Audit Logs Channel",
            warnsField: "⚠️ Warning Escalation Tiers",
            lockdownField: "🔒 Emergency Lockdown",
            alertsField: "🛡️ Staff Alerts & Hierarchy",
            ticketField: "🎫 Ticket Category System",
            shieldField: "⚡ 100% Full Shield",
            shieldValue: "Instantly activate all defense shields at maximum security",
            deployField: "🚀 Interactive Verification Panel",
            deployValue: "Deploy the interactive button panel into a channel",
            resetField: "🔄 Reset Defaults",
            resetValue: "Restore recommended baseline security settings"
        },
        honeypot: {
            title: "🍯 Honeypot Trap System",
            activated: "Honeypot Successfully Configured!",
            activatedDesc: "This channel is now under active surveillance as a **Honeypot**.\nAny raider or selfbot posting here will be neutralized immediately.",
            autoSetupSuccess: "🚀 Honeypot trap channel created and configured successfully!",
            autoSetupTopic: "⚠️ ShieldGuard Honeypot surveillance channel. DO NOT POST HERE or you will be banned instantly.",
            disabled: "🍯 Honeypot Disabled",
            disabledDesc: "Honeypot trap channel surveillance has been deactivated successfully.",
            statusTitle: "🍯 Honeypot System Status",
            alertTitle: "🍯 SECURITY ALERT : Honeypot Trap Triggered!",
            alertDesc: "A raider or selfbot posted a message in the trap channel."
        },
        moderation: {
            banSuccess: "✅ Member banned successfully.",
            kickSuccess: "✅ Member kicked successfully.",
            muteSuccess: "✅ Member muted successfully.",
            unmuteSuccess: "✅ Member unmuted successfully.",
            warnSuccess: "✅ Warning recorded.",
            purgeSuccess: "✅ Messages purged successfully.",
            lockdownSuccess: "🔒 Channels locked successfully.",
            unlockSuccess: "🔓 Channels unlocked successfully."
        },
        ticket: {
            panelTitle: "🎫 Support & Help Desk",
            panelDesc: "Need assistance, have a question or need to report something?\nClick the button below to open a private ticket with the staff team.",
            openButton: "Open a ticket",
            welcomeTitle: "🎫 Support Ticket",
            welcomeDesc: "👋 Hello! Please explain your inquiry in detail. A staff member will assist you shortly.",
            claimButton: "Claim Ticket",
            closeButton: "Close Ticket",
            logsButton: "Transcript / Logs",
            claimedBy: "🙋‍♂️ This ticket is now assigned to",
            closedConfirm: "🔒 Are you sure you want to close this ticket?"
        },
        languageCmd: {
            setSuccess: "🌐 **Server language changed successfully: English!**\nAll configuration panels, security alerts, and bot messages will now display in English.",
            currentLang: "🌐 **Current server language:** `English`"
        }
    }
};

/**
 * Récupère la langue configurée pour un serveur (fr par défaut)
 */
function getLanguage(guildId) {
    if (!guildId) return 'fr';
    const cfg = getConfig(guildId) || {};
    return (cfg.lang === 'en') ? 'en' : 'fr';
}

/**
 * Définit la langue du serveur et la sauvegarde
 */
function setLanguage(guildId, lang) {
    const validLang = (lang === 'en') ? 'en' : 'fr';
    updateConfig(guildId, 'lang', validLang);
    return validLang;
}

/**
 * Traduit une clé imbriquée (ex: "setting.title") pour un serveur
 */
function t(guildId, keyPath, fallback = "") {
    const lang = getLanguage(guildId);
    const keys = keyPath.split('.');
    
    let current = translations[lang];
    for (const k of keys) {
        if (!current || current[k] === undefined) {
            // Fallback vers français si manquant en anglais
            let fb = translations.fr;
            for (const fk of keys) {
                if (!fb || fb[fk] === undefined) return fallback || keyPath;
                fb = fb[fk];
            }
            return fb;
        }
        current = current[k];
    }
    return current;
}

module.exports = {
    getLanguage,
    setLanguage,
    t,
    translations
};
