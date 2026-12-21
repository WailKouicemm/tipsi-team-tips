# Documentation technique

[← README](../README.md)

Chaque section donne le schéma, puis les choix et leur raison.

1. [Architecture](#1-architecture) · 2. [Code propre](#2-code-propre) · 3. [Base de données](#3-base-de-données) · 4. [API](#4-api) ·
   5. [Paiement](#5-paiement) · 6. [Répartition et clôture](#6-répartition-et-clôture) · 7. [Sécurité](#7-sécurité) ·
   8. [Tests et CI](#8-tests-et-ci) · 9. [Limites connues](#9-limites-connues)

## 1. Architecture

```mermaid
flowchart LR
    client["📱 Client<br/>navigateur"]
    manager["💻 Gérant<br/>navigateur"]

    subgraph docker["docker compose"]
        web["web — nginx<br/>:8080<br/>front React + proxy"]
        api["api — Express<br/>:3000<br/>/api/v1/…"]
        provider["payment-provider<br/>:4001<br/>faux prestataire"]
        db[("PostgreSQL 16<br/>:5433")]
        job(["job de réconciliation<br/>toutes les 30 s"])
    end

    client -->|"/t/:slug"| web
    manager -->|"/manager"| web
    web -->|"/api/v1/*"| api
    web -->|"POST /provider/tokens"| provider
    api -->|"POST /payments<br/>GET /payments/:id"| provider
    provider -->|"webhook signé HMAC<br/>POST /api/v1/webhooks/payment-provider"| api
    api --> db
    job -.->|"GET /payments?reference="| provider
    job -.-> db
    api --- job
```

```text
apps/api/src/
├── features/<feature>/       restaurants, tips, webhooks, reconciliation, auth, team, dashboard, closing, health
│   ├── *.routes.ts           l'URL et les middlewares (auth, limite de débit)
│   ├── *.controller.ts       HTTP : lit et valide la requête (Zod), choisit le code de réponse
│   ├── *.service.ts          le métier et les transactions, sans HTTP
│   └── *.repository.ts       l'accès à la base (Prisma)
├── payments/                 le port PaymentProvider + l'adaptateur du faux prestataire
└── shared/                   config, logger, erreurs, base, middlewares, utilitaires

apps/web/src/
├── shared/                   client HTTP, textes métier, euros ↔ centimes, types
├── features/tip/             la page client (montant, carte, suivi)
├── features/manager/         connexion, dashboard, présence, parts, historique, équipe
└── pages/                    assemblent les features
```

| Choix | Pourquoi |
| --- | --- |
| 3 applications dans un monorepo npm (api, faux prestataire, web) | Un seul dépôt, une seule commande d'installation et de test, des versions cohérentes. |
| Le prestataire est un service séparé | De vrais appels réseau : lenteur, panne, webhook perdu ou en double se produisent comme en production. |
| nginx comme seule porte d'entrée | Un seul port exposé ; il sert le front et ne laisse passer que `/api/` et `POST /provider/tokens`. |
| Organisation par feature : routes → controller → service → repository | Tout le code d'une fonctionnalité au même endroit ; chaque couche a un seul rôle (HTTP, métier, base). |
| Port `PaymentProvider` + adaptateur | Le métier ne dépend pas du prestataire : en changer revient à écrire un adaptateur. |
| TypeScript partout, Express 5, Zod | Types de bout en bout ; Zod valide les entrées et la configuration au même endroit. |
| React sans autre bibliothèque | Deux écrans simples : le routage tient en 3 lignes, rien à apprendre ni à maintenir en plus. |
| Interface sans terme technique | L'utilisateur voit des statuts métier (« En cours », « Confirmé »), pas d'id ni de code d'erreur. |
| Suivi du statut par interrogation chaque seconde | La décision arrive en 2 à 5 s : plus simple qu'un WebSocket, pour le même résultat. |
| Logs JSON (pino) avec un nom d'événement | Lisibles par une machine ; un `requestId` suit une requête de nginx jusqu'au prestataire. |
| Préfixe de version `/api/v1` défini une seule fois | Une v2 se monte à côté sans toucher aux routes existantes. |
| Docker multi-stage, utilisateur non root | Images légères, sans outils de build ; un conteneur compromis n'a pas les droits root. |

## 2. Code propre

| Règle | Pourquoi |
| --- | --- |
| Des noms qui disent ce que fait le code (`insertTipIfNew`, `transitionTip`, `findClosingCovering`) | Le code se lit sans commentaire ; un commentaire court en anglais seulement pour un cas non évident (`// in case …`). |
| Petites fonctions, fichiers de moins de 150 lignes | Chaque fichier se lit en entier et a une seule responsabilité. |
| Fonctions simples, pas de classes (sauf les erreurs) | Moins d'abstraction : on suit le code de la route jusqu'à la base sans détour. |
| Une couche, un rôle : le controller fait le HTTP, le service le métier, le repository la base | Un changement de règle métier ne touche pas au HTTP, et inversement. |
| Règles métier en fonctions pures (`splitEqually`, décision de statut, signature) | Testables sans base ni réseau, résultat toujours identique. |
| Dépendances injectées (`deps` : base, horloge, prestataire, logger) | Les tests remplacent l'horloge ou le prestataire sans bricolage. |
| Erreurs typées (`AppError` avec un code et un statut HTTP) | Un seul gestionnaire d'erreurs, des réponses cohérentes. |
| Code en anglais, interface et documentation en français | Le code suit les conventions de l'écosystème ; l'utilisateur lit sa langue. |
| TDD par petits pas : un test rouge, le code minimal, un commit | Chaque comportement est couvert ; l'historique git raconte la construction pas à pas. |
| TypeScript strict, ESLint, Prettier, vérifiés par la CI | Le style et les types ne se discutent pas en revue : ils sont vérifiés automatiquement. |

## 3. Base de données

```mermaid
erDiagram
    restaurants ||--o{ managers : "a"
    restaurants ||--o{ team_members : "emploie"
    restaurants ||--o{ shifts : ""
    restaurants ||--o{ tips : "reçoit"
    team_members ||--o{ shifts : "présent le"
    tips ||--o{ tip_events : "timeline"
    tips |o--o{ webhook_events : "reçus pour"
    restaurants ||--o{ closings : "clôture"
    closings ||--o{ closing_shares : "parts figées"
    team_members ||--o{ closing_shares : "reçoit"

    restaurants {
        uuid id PK
        text slug UK "dans l URL"
        text name
        text timezone "Europe/Paris"
    }
    managers {
        uuid id PK
        uuid restaurant_id FK
        text username UK
        text password_hash "scrypt$sel$empreinte"
    }
    team_members {
        uuid id PK
        uuid restaurant_id FK
        text display_name
        bool active
    }
    shifts {
        uuid member_id PK "FK"
        date business_date PK
        uuid restaurant_id FK
    }
    tips {
        uuid id PK
        uuid restaurant_id FK
        int amount_cents "CHECK 100..20000"
        char currency "EUR"
        text status "pending | succeeded | failed"
        text failure_reason
        text idempotency_key "UNIQUE avec restaurant_id"
        text request_hash
        text provider_payment_id UK
        date business_date "jour local du restaurant"
        timestamptz created_at
        timestamptz updated_at
    }
    tip_events {
        bigint id PK
        uuid tip_id FK
        text type "created, status_changed, reconciled…"
        jsonb data
        timestamptz created_at
    }
    closings {
        uuid id PK
        uuid restaurant_id FK
        date period_start "début de période"
        date period_end "sans chevauchement (EXCLUDE)"
        int total_cents
        timestamptz closed_at
        uuid closed_by FK "le gérant"
    }
    closing_shares {
        uuid closing_id PK "FK"
        uuid member_id PK "FK"
        int amount_cents
    }
    webhook_events {
        text event_id PK "dédoublonnage"
        text type
        uuid tip_id FK
        timestamptz received_at
    }
```

| Choix | Pourquoi |
| --- | --- |
| PostgreSQL | Transactions, contraintes, verrous de ligne et contraintes d'exclusion : la base garantit les règles critiques. |
| Migrations SQL + Prisma pour les requêtes | Le SQL donne le contrôle total du schéma ; Prisma donne des requêtes typées. Un test vérifie qu'ils restent identiques. |
| Montants en centimes (`INTEGER`) | Pas d'erreur d'arrondi, contrairement aux nombres décimaux. |
| `CHECK` et `UNIQUE` sur les règles critiques | Montant, statut, clé d'idempotence : la base refuse une donnée invalide même si le code se trompe. |
| `business_date`, le jour local du restaurant | Un pourboire à 0 h 30 compte pour le jour du service, pas pour le jour UTC. |
| `restaurant_id` sur chaque table, volontairement redondant (`shifts`, `tips`… le portent aussi) | Plusieurs restaurants sans migration ; requêtes fréquentes servies par un index sans jointure (`shifts (restaurant_id, business_date)`) ; chaque requête filtre par restaurant, ce qui isole les données. La cohérence est vérifiée par l'API ; une clé étrangère composée la garantirait aussi en base. |
| État (`tips`), historique (`tip_events`), dédoublonnage (`webhook_events`) séparés | Une table, une responsabilité : l'état se lit vite, l'historique s'écrit en ajout seul, les doublons sont bloqués par une clé primaire. |
| Parts en lignes (`closing_shares`), pas en JSON | Clé étrangère vers le membre, `CHECK` sur le montant, index pour l'historique d'un membre. |
| Clôture sur une période + contrainte `EXCLUDE` | Jour, semaine ou mois avec le même schéma ; deux clôtures ne peuvent pas se chevaucher. |
| Un index par requête fréquente | PostgreSQL n'indexe pas seul les clés étrangères : pourboires du jour, `pending` à réconcilier (index partiel), présents du jour, équipe, parts d'un membre. |

## 4. API

| Route | Rôle |
| --- | --- |
| `GET /api/v1/public/restaurants/:slug` | Restaurant, montants proposés, limites |
| `POST /api/v1/public/restaurants/:slug/tips` | Crée un pourboire (`Idempotency-Key` obligatoire) |
| `GET /api/v1/public/tips/:id` | Statut d'un pourboire |
| `POST /api/v1/manager/login` · `GET /api/v1/manager/me` | Connexion du gérant, session |
| `GET /api/v1/manager/dashboard?date=` | Totaux, pourboires, présence, parts, clôture |
| `GET /api/v1/manager/tips/:id/events` | Historique d'un pourboire |
| `GET`, `POST`, `PATCH /api/v1/manager/members` | Équipe |
| `PUT /api/v1/manager/shifts/:date` | Présents du jour |
| `POST /api/v1/manager/days/:date/close` | Clôture de la journée |
| `POST /api/v1/webhooks/payment-provider` | Webhook signé du prestataire |
| `GET /health` · `GET /ready` | Le processus répond · la base répond |
| Prestataire : `POST /tokens`, `POST /payments`, `GET /payments/:id`, `GET /payments?reference=` | Token de carte, paiement, lecture pour la réconciliation |

| Choix | Pourquoi |
| --- | --- |
| Routes publiques et routes gérant séparées | Le client n'a pas de compte ; le gérant passe par un token vérifié sur chaque route. |
| Le restaurant du gérant vient de son token | Un gérant ne peut pas lire ni modifier un autre restaurant en changeant un paramètre. |
| `PUT` qui remplace toute la présence du jour | Renvoyer la même liste donne le même résultat : pas d'état intermédiaire. |
| Codes HTTP précis (201, 202, 400, 401, 404, 409, 429, 503) | Le client sait s'il doit corriger, réessayer ou attendre. |

## 5. Paiement

```mermaid
sequenceDiagram
    autonumber
    participant B as Navigateur
    participant P as Faux prestataire
    participant A as API
    participant D as PostgreSQL

    B->>P: POST /tokens (numéro, date, CVC)
    P-->>B: tok_…
    B->>A: POST /api/v1/public/restaurants/:slug/tips<br/>{ amountCents, paymentMethod: tok_… } + Idempotency-Key
    A->>D: transaction : tip "pending" + événements created, provider_requested
    A->>P: POST /payments (après le COMMIT)<br/>Idempotency-Key = id du pourboire
    P-->>A: 202 { id: pay_…, status: pending }
    A->>D: provider_payment_id
    A-->>B: 201 { tipId, status: "pending" }
    loop toutes les secondes
        B->>A: GET /api/v1/public/tips/:id
    end
    Note over P: décision 2 à 5 s plus tard
    P->>A: POST /api/v1/webhooks/payment-provider<br/>Webhook-Signature: t=…,v1=HMAC-SHA256
    A->>D: transaction : verrou FOR UPDATE, dédoublonnage par event_id,<br/>"succeeded" + événement status_changed
    A-->>P: 200
    A-->>B: status "succeeded" → « Merci ! »
```

```mermaid
stateDiagram-v2
    [*] --> pending: POST /tips
    pending --> succeeded: webhook payment.succeeded<br/>ou réconciliation
    pending --> failed: carte refusée, prestataire injoignable,<br/>paiement perdu ou non transmis
    succeeded --> [*]
    failed --> [*]
    note right of pending
        timeout ou 5xx du prestataire :
        il a peut-être débité,
        on reste pending et la réconciliation tranche
    end note
```

| Choix | Pourquoi |
| --- | --- |
| Tokenisation de la carte dans le navigateur | Le numéro ne passe que par le prestataire : l'API n'a aucune donnée de carte à protéger. |
| `Idempotency-Key` générée par le navigateur | Seul celui qui renvoie la requête sait que c'est la même : double clic ou réseau coupé ne créent pas deux pourboires. |
| Empreinte de la requête (`request_hash`) | Même clé avec un autre montant : 409 au lieu de renvoyer un résultat qui ne correspond pas. |
| L'id du pourboire comme clé envoyée au prestataire | Une nouvelle tentative de l'API ne débite pas deux fois. |
| Appel au prestataire après le `COMMIT` | Aucun appel réseau dans une transaction : pas de verrou tenu pendant un appel lent. |
| Timeout ou 5xx : le pourboire reste `pending` | Le prestataire a peut-être débité : on n'annonce pas un refus faux. Connexion refusée ou 4xx : `failed`, rien n'a été débité. |
| Webhook signé HMAC-SHA256 avec horodatage, tolérance 5 min | Refuse les faux webhooks et les rejeux ; comparaison en temps constant. |
| Dédoublonnage par `event_id` | Les webhooks sont livrés « au moins une fois » : un doublon répond 200 sans rien changer. |
| `SELECT … FOR UPDATE` puis `UPDATE … WHERE status = 'pending'` | Webhook et réconciliation simultanés : un seul gagne, un statut final ne change plus. |
| Statut et événement dans la même transaction | Chaque changement de statut a sa trace dans l'historique, sans exception. |
| Réconciliation toutes les 30 s des `pending` de plus de 2 min | Rattrape un webhook perdu, une panne du prestataire ou un plantage de l'API. |

## 6. Répartition et clôture

| Choix | Pourquoi |
| --- | --- |
| Seuls les pourboires confirmés sont répartis | Un `pending` peut encore échouer ; un `failed` n'a pas été encaissé. |
| Parts égales entre les présents du jour | Règle simple et vérifiable ; la présence est saisie par jour dans `shifts`. |
| Centimes restants aux premiers ids triés (plus grand reste) | La somme des parts est toujours égale au total, et le résultat est le même à chaque calcul (testé par propriétés). |
| Parts calculées tant que la journée est ouverte | Une présence corrigée ou un pourboire confirmé est pris en compte immédiatement. |
| Clôture qui enregistre les parts et verrouille la présence (409) | Des montants figés sont nécessaires avant tout versement ; le passé ne change plus. |
| Même fonction de calcul pour le dashboard et la clôture (`computeDay`) | Ce qui est affiché est exactement ce qui est enregistré. |
| Pourboire confirmé après la clôture affiché à part | Les parts enregistrées restent intactes ; le montant n'est pas perdu. |

## 7. Sécurité

| Choix | Pourquoi |
| --- | --- |
| Secrets par variables d'environnement validées par Zod, `.env` ignoré | Aucun secret dans le dépôt ; une configuration invalide bloque le démarrage. |
| Refus de démarrer avec les secrets de développement hors mode démo | Une mise en production avec une valeur par défaut est impossible. |
| Mots de passe hachés en scrypt avec sel | Un vol de la base ne donne pas les mots de passe. |
| Même réponse 401 pour un identifiant inconnu ou un mauvais mot de passe, 10 essais par minute | On ne peut ni deviner les identifiants ni tester des mots de passe en masse. |
| Session signée HMAC, valable 8 h | Aucune table de sessions ; un token modifié est refusé. |
| Helmet, CSP, `nosniff`, corps de requête limités, limite de débit | Réduit les attaques classiques du navigateur et les abus. |
| Logs qui masquent `Authorization`, signatures et mots de passe | Les logs peuvent être partagés sans fuite. |
| Base, API et prestataire en écoute locale seulement | Seul nginx est joignable de l'extérieur. |

## 8. Tests et CI

| Catégorie | Ce qui est testé | Pourquoi |
| --- | --- | --- |
| Unitaires (131) | Répartition, signature, mots de passe, configuration, textes du front | Rapides, sans base : la logique pure. |
| Intégration (157) | L'API sur un vrai PostgreSQL (Testcontainers) | Les garanties reposent sur la base : contraintes, verrous, transactions. |
| Bout en bout | Toute la stack Docker, un vrai pourboire jusqu'au webhook | Vérifie l'assemblage : nginx, API, prestataire, base. |

La CI lance la qualité du code (types, lint, formatage), les tests unitaires et d'intégration en parallèle, puis le
test de bout en bout s'ils sont verts.

## 9. Limites connues

- Pas de ledger en partie double ni de clôture automatique ; pas d'ajustement pour un pourboire confirmé après la clôture.
- Le faux prestataire garde ses paiements en mémoire ; ses tokens ne sont pas à usage unique.
- Un seul gérant, session en `sessionStorage` sans révocation avant expiration.
- Devise et limites de montant fixées par des `CHECK` ; l'appartenance d'un membre au restaurant est vérifiée par l'API,
  pas par une clé étrangère composée.
- Limite de débit en mémoire, par instance ; pas de HTTPS en local.
- `npm audit` signale une alerte sur `effect`, dépendance interne de la CLI Prisma.
