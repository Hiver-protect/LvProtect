# 🛡️ ShieldGuard • Système de Sécurité Discord 24/7

ShieldGuard est une solution de cybersécurité Discord complète, autonome et multi-serveur conçue sous **Node.js** et **discord.js v14**.

---

## ⚡ Fonctionnalités Clés

### 🛡️ 1. Matrice de Défense & Anti-Raid 24/7
- **Anti-Raid Dynamique :** Seuil adaptatif d'arrivées (par tranche de 15s) avec mise en sourdine, confinement ou expulsion immédiate.
- **Anti-Bot Rogue & Nuke :** Expulsion automatique des bots non vérifiés, surveillance anti-suppression massive de salons, rôles et bans.
- **Pot de Miel (Honeypot) :** Salon piège automatisé neutralisant instantanément les selfbots et scripts de raid.
- **Anti-Phishing & Anti-Scam :** Détection d'IP loggers, faux liens Discord Nitro, Steam scams et fuites de jetons (Token grab).
- **Mode Nuit Automatique :** Renforcement autonome des défenses chaque nuit entre 23h et 07h.
- **Auto-Modération & Warns :** Paliers d'avertissements progressifs (Warn -> Sourdine -> Expulsion -> Bannissement).

### ⚙️ 2. Panneau de Configuration `/setting`
- Reproduit selon l'esthétique officielle avec bordure rouge `0xED4245`.
- **5 Onglets Dynamiques :** `Général`, `Arrivées`, `Protection`, `Modération`, `Utilitaires`.
- **Bouton 1-Click Shield 100% :** Déploiement instantané du niveau maximal de protection.
- Modal de personnalisation pour messages de bienvenue et seuil anti-raid.

### 📊 3. Infrastructure & Télémétrie en Temps Réel
- **Statut SOC (`1577049234497216539`) :** Actualisation automatique toutes les 15 secondes avec jauge de RAM, charge CPU et latence.
- **GitHub Feeds (`1577049234497216540`) :** Flux en direct de chaque commit et push GitHub avec auteur, diff et liens.
- **Changelog Bilingue FR / EN (`1577049234497216538`) :** Notification automatique à chaque commit GitHub.
- **Logs d'Arrivées (`1577049234983620628`) :** Suivi des invitations du bot sur de nouveaux serveurs.
- **Logs de Départs (`1577049234983620629`) :** Traçabilité des serveurs quittés.
- **Sentinel d'Erreurs (`1577049234983620630`) :** Interception anti-crash avec stack trace en direct.

---

## 🚀 Catalogue des 9 Commandes Slash

| Commande | Description |
| :--- | :--- |
| **`/setting`** | Panneau de configuration principal avec onglets et boutons d'action. |
| **`/help`** | Centre d'aide interactif avec documentation par module. |
| **`/honeypot`** | Configuration du salon piège anti-selfbots (`auto-setup`, `set`, `status`, `disable`). |
| **`/moderation`** | 15 sous-commandes de modération (ban, kick, mute, warn, lockdown, purge...). |
| **`/autoroles`** | Gestion des rôles automatiques à l'arrivée (membres, bots ou tous). |
| **`/addrole`** | Attribution sécurisée d'un rôle avec vérification de hiérarchie. |
| **`/removerole`** | Retrait sécurisé d'un rôle avec log d'audit. |
| **`/ticket`** | Système complet de tickets (panneau d'accueil, claim, fermeture et logs). |
| **`/changelog`** | Consultation du journal des mises à jour bilingue. |

---

## 🔧 Installation & Démarrage

```bash
# 1. Cloner le projet
git clone https://github.com/Hiver-protect/LvProtect.git
cd LvProtect

# 2. Installer les dépendances
npm install

# 3. Configurer l'environnement
cp .env.example .env
# Renseigner DISCORD_TOKEN dans le fichier .env

# 4. Lancer le bot
npm start
```

---

## 📄 Licence
Ce projet est distribué sous licence **MIT**.
