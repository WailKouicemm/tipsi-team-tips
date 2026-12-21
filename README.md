# Tipsi — pourboires d'équipe

Un client laisse un pourboire depuis son téléphone. Un prestataire de paiement (simulé) le confirme ou le refuse
quelques secondes plus tard. Le gérant voit les pourboires, leur statut et la part de chaque membre présent.

Trois applications : **le site** (client et gérant), **l'API**, et **un faux prestataire de paiement**.
Diagrammes, base de données et routes : [documentation technique](docs/technique.md).

## Comment lancer le projet

Prérequis : Docker avec Compose v2.

```bash
docker compose up --build
```

- Page client : [http://localhost:8080/t/le-bistrot](http://localhost:8080/t/le-bistrot)
- Espace gérant : [http://localhost:8080/manager](http://localhost:8080/manager) — identifiant `bistrot`, mot de passe `bistrot-demo` (mode démo)
- Cartes de test : `4242 4242 4242 4242` acceptée, `4000 0000 0000 0002` refusée (date `12/30`, code `123`) ; en mode
démo, deux liens les remplissent
- Logs : `docker compose logs -f api payment-provider` · remise à zéro : `docker compose down -v`
- Tests (Node 22+ et Docker) : `npm install` puis `npm test` · parcours complet automatique : `scripts/smoke.sh`

Démo en 3 minutes : payer 5 € avec la carte acceptée (« en cours » puis « Merci ! »), puis avec la carte refusée ;
dans l'espace gérant, cocher les présents (les parts se recalculent) et ouvrir l'historique d'un pourboire ; lancer un
paiement puis `docker compose stop api` et `docker compose start api` : le prestataire réessaie le webhook, et le
pourboire n'est confirmé qu'une fois.

## Comment ça marche

1. Le client choisit un montant ; sa carte part **directement au prestataire**, qui renvoie un jeton (**tokenisation**).
2. L'API enregistre le pourboire « en cours » et demande le paiement au prestataire.
3. Quelques secondes plus tard, le prestataire envoie le résultat par **webhook signé** ; la page du client, qui
 interroge le statut chaque seconde (**polling**), affiche « Merci ! » ou « Refusé ».
4. Le gérant coche les présents ; les pourboires confirmés sont répartis entre eux. Il **clôture** la journée pour
 figer les parts.

## Choix principaux

**Le périmètre.** Le vrai risque du sujet est le paiement **asynchrone** : payer deux fois, perdre une confirmation,
afficher un statut faux. J'ai concentré le temps sur un paiement fiable et une répartition exacte, avec une interface
simple.

**Le paiement**


| Mécanisme                                                | Pourquoi                                                                |
| -------------------------------------------------------- | ----------------------------------------------------------------------- |
| Faux prestataire dans un **service séparé**              | Retards, pannes et doublons se produisent vraiment, comme en production |
| **Tokenisation**                                         | La carte ne passe pas par l'API : aucune donnée de carte à protéger     |
| **Idempotence** (`Idempotency-Key`, contrainte `UNIQUE`) | Un double clic ou un réseau coupé ne fait pas payer deux fois           |
| Appel au prestataire **après le `COMMIT`**               | Aucun appel réseau dans une transaction                                 |
| **Webhook signé** HMAC-SHA256, horodaté                  | Faux webhooks et rejeux refusés ; seul le prestataire fixe le statut    |
| **Retries avec backoff exponentiel** (1, 2, 4, 8, 16 s)  | Le résultat arrive même si l'API était momentanément indisponible       |
| **Déduplication** par `event_id`                         | Livraison *at-least-once* : un doublon n'a aucun effet                  |
| **Machine à états** + verrou `FOR UPDATE`                | `pending` → `succeeded` ou `failed`, définitif ; pas de race condition  |
| **Timeout = reste `pending`**                            | Le prestataire a peut-être débité : on n'affiche pas un refus faux      |
| **Réconciliation** toutes les 30 s                       | Rattrape un webhook perdu, une panne ou un redémarrage                  |


**La répartition**

- Seuls les pourboires **confirmés** sont répartis, à **parts égales** entre les présents du jour.
- Calcul en **centimes entiers** avec la **méthode du plus grand reste** : la somme des parts est toujours égale au
total, vérifié par des **tests par propriétés**.
- Le bouton **« Clôturer la journée »** enregistre les parts et verrouille la présence ; en production, un **cron
job** le ferait aussi chaque nuit.

**La stack**

| Rôle | Outil | Pourquoi |
| --- | --- | --- |
| Langage | TypeScript partout | Un seul langage, des types partagés, les erreurs détectées avant l'exécution |
| API | Node.js + Express, validation Zod | Simple et répandu ; Zod valide les entrées et donne les types |
| Base de données | PostgreSQL, Prisma, migrations SQL | De l'argent : transactions, verrous et contraintes ; requêtes typées, schéma en SQL |
| Site | React | Standard, et suffisant pour deux écrans simples |
| Point d'entrée | nginx | Une seule adresse pour le site et l'API, en-têtes de sécurité |
| Lancement | Docker Compose | Toute l'application démarre en une commande |
| Tests | Vitest, Supertest, Testcontainers | Rapides, et sur un vrai PostgreSQL pour tester les vraies garanties |
| CI | GitHub Actions | Intégrée au dépôt : chaque push est vérifié |

**Architecture et clean code**

- Code **découpé par fonctionnalité**, en couches : `routes` → `controller` → `service` → `repository`.
- Le prestataire derrière une interface (**Ports & Adapters**).
- Règles métier en **fonctions pures**, faciles à tester.
- **Noms explicites** plutôt que commentaires, petites fonctions, fichiers courts.
- **TDD** par petites étapes, commits au format **Conventional Commits**.

**Les données**

- Montants en **centimes**, jour du service dans le **fuseau du restaurant**.
- Intégrité garantie par la base : `UNIQUE`, `CHECK`, **contrainte d'exclusion** ; un **index** par requête fréquente.
- `restaurant_id` **volontairement** sur chaque table (**multi-tenant**, dénormalisation choisie) : plusieurs
restaurants sans changer le schéma, requêtes servies par un index **sans jointure**, données **isolées** par
restaurant.

**La sécurité**

- **Aucun secret dans le dépôt** : variables d'environnement validées au démarrage.
- Mots de passe hachés en **scrypt**, **rate limiting**, **session signée** de 8 h.
- Le gérant ne voit **que son restaurant**.
- En-têtes de sécurité, conteneurs **sans root**, logs **sans données sensibles**.

**La qualité**

- **288 tests** : unitaires, intégration sur un vrai PostgreSQL, bout en bout.
- La **CI** vérifie types, lint et formatage, lance les tests, puis fait passer un vrai pourboire sur toute la stack.

### Volontairement écarté

- **Un vrai prestataire, 3-D Secure, remboursements** : le faux prestataire reproduit déjà les mécanismes clés.
- **Plusieurs restaurants dans l'interface, plusieurs gérants** : la base est déjà prête.
- **La clôture automatique et les versements aux serveurs** : le bouton suffit à montrer la règle.
- **Le temps réel (WebSocket)** : le polling suffit pour un résultat qui arrive en quelques secondes.
- **Le design travaillé et la mise en ligne** : priorité à la solidité.

## Ce que je ferais avec deux jours de plus

**s'adapter à chaque restaurant**

1. **Clôture automatique** (cron job) et **ajustements** pour les pourboires confirmés après la clôture.
2. **Règles de répartition au choix** : parts égales, aux heures, par rôle ; clôture par jour, semaine ou mois.
3. **Un espace serveur** : chacun voit ses pourboires et ses parts.
4. **Le quotidien** : QR code par table, montants suggérés, statistiques, export pour la paie.

 **paiement, sécurité et argent**

5. **Apple Pay, Google Pay et 3-D Secure**, puis un vrai prestataire par un nouvel adaptateur.
6. **Anti-fraude** : limites par carte et par appareil, détection des rafales, score de risque.
7. **La production** : HTTPS, rôles, cookie de session sécurisé, tests navigateur et tests de charge.
8. **L'observabilité (logs, métriques, traces)** : les logs JSON existent déjà (avec un `requestId` de bout en bout) ;
 j'ajouterais leur centralisation, des **métriques** Prometheus et des tableaux Grafana (paiements par statut,
 délai des webhooks, `pending` en attente, résultats de la réconciliation), des **traces** OpenTelemetry entre
 nginx, l'API et le prestataire, et des **alertes** (paiements bloqués, signatures invalides).
9. **Portefeuilles et versements** (payouts) aux serveurs, avec idempotence, webhook et réconciliation.
10. **Un ledger en partie double** : chaque mouvement d'argent devient une écriture équilibrée, pour savoir à tout moment
où est chaque centime.

## Comment j'ai utilisé l'IA

J'ai utilisé un assistant de code comme un binôme : je décidais du périmètre, de l'architecture et des règles, il
proposait le code par petites étapes, et je relisais et testais chaque étape avant de la garder.

**Où elle m'a aidé**

- Structurer le plan et lister les cas réels du paiement (doublons, pannes, retards).
- Écrire les tests en premier, puis le code qui les fait passer.
- Préparer Docker, la CI et la documentation.
- Relire la sécurité (secrets, en-têtes, exposition des services).

**Où elle s'est trompée**

- Elle a parfois annoncé des tests verts alors qu'ils échouaient.
- Certains tests étaient fragiles (données en double, dates mal choisies).

- Elle a parfois mal compris une demande et modifié la mauvaise partie du code.

