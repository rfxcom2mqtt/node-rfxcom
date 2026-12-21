# Plan de migration : node-rfxcom de `serialport` → `serialport-rs`

**Cible :** faire fonctionner `node-rfxcom` (v2.6.2) sous Node.js 26 avec le binding Rust `serialport-rs` (v1.3.0), qui supporte Node `>=22 <27`.

**Raison :** `serialport` v11 (actuel) n'a pas de prébuilds pour Node 26 et peut se bloquer sur l'event-loop de Node 26.4+. `serialport-rs` est un binding Rust (Node-API 8) conçu pour corriger ce problème.

---

## Périmètre du changement

Toute l'accès au port série est centralisé dans un seul fichier :

- `lib/rfxcom.js` — import de `SerialPort`, instantiation, `pipe`, `open`, `close`, `flush`, `write`, `isOpen`, événements `open/error/close`.
- `test/helper.js` — `FakeSerialPort` (mock utilisé par toute la suite de tests Jasmine).
- `package.json` — dépendance + `engines.node`.
- `bin/find-rfxcom.js` — appelle `rfxcom.RfxCom.list()` (méthode inexistante ; probablement censé être `SerialPort.list()`).
- `bin/set-protocols.js` — n'utilise `serialport` qu'indirectement via `RfxCom` (pas de modification directe nécessaire).

**Ne sont pas concernés :** tous les parseurs de protocole RFXcom (`lib/lighting1.js`, `lib/blinds1.js`, etc.) — ils traitent des tableaux d'octets en mémoire, pas l'I/O série.

---

## Phase 0 — Décision de fork (recommandée)

Le dépôt upstream `rfxcom/node-rfxcom` est peu actif (dernier commit `12999d4`, correction mineure) et verrouille `serialport` en `^11.0.1` avec `engines.node >=14.21.2`.

**Recommandation :** forker le projet sur GitHub (votre propre org/compte), cloner le fork, y appliquer le plan ci-dessous, et publier votre propre version (ex. `rfxcom@2.7.0` ou `rfxcom@3.0.0`). Cela vous donne le contrôle total sur la dépendance et la version Node supportée.

Si vous ne souhaitez pas publier, le clone local suffit pour un usage interne.

---

## Phase 1 — `package.json`

Modifier deux champs :

```json
{
  "engines": {
    "node": ">=22.0.0 <27.0.0"
  },
  "dependencies": {
    "date-format": "^4.0.14",
    "queue": "^6.0.2",
    "serialport-rs": "^1.3.0"
  }
}
```

**Pourquoi :**
- `serialport-rs` exige Node `>=22 <27` (son propre `engines`). On aligne `engines.node` en conséquence.
- `^1.3.0` accepte les patchs futurs de la 1.x sans casser l'API majeure.

**À supprimer éventuellement :** `package-lock.json` sera régénéré à l'installation.

---

## Phase 2 — `lib/rfxcom.js` (cœur du changement)

### 2.1 Remplacer l'import (ligne 3)

**Avant :**
```js
const { SerialPort } = require("serialport"),
```

**Après :**
```js
const { SerialPort } = require("serialport-rs"),
```

`serialport-rs` supporte CommonJS (`require`) et ESM, donc pas de changement de système de modules.

### 2.2 Gérer l'option `lock: false` (ligne 291)

`serialport-rs` définit `lock` par défaut à `true`, et **Windows rejette `false`**. `node-rfxcom` passe actuellement `lock: false`.

**Option A (sûre, recommandée) :** ne pas passer `lock` du tout (laisser le défaut `true`), sauf si vous avez besoin de partager le port avec un autre processus.

**Option B (compatibilité Windows) :**
```js
self.serialport = new SerialPort({
    path: self.device,
    baudRate: 38400,
    autoOpen: false,
    ...(process.platform !== "win32" ? { lock: false } : {})
});
```

### 2.3 Vérifier le reste du fichier

Aucun autre changement ne devrait être nécessaire dans `lib/rfxcom.js` car l'API de `serialport-rs` couvre tous les appels utilisés :

| Appel dans `node-rfxcom` | Équivalent `serialport-rs` | Statut |
|--------------------------|---------------------------|--------|
| `new SerialPort({path, baudRate, lock, autoOpen})` | `new SerialPort({path, baudRate, lock?, autoOpen})` | ✓ |
| `serialport.pipe(transform)` | Duplex stream, `pipe()` supporté | ✓ |
| `serialport.on("open"...)` | Événement `open` émis | ✓ |
| `serialport.on("error"...)` | Événement `error` émis | ✓ |
| `serialport.on("close"...)` | Événement `close` émis | ✓ |
| `serialport.open()` | `open(callback?)` | ✓ |
| `serialport.close(null, null)` | `close(callback?, disconnectError?)` | ✓ |
| `serialport.isOpen` | `readonly isOpen: boolean` | ✓ |
| `serialport.flush(callback)` | `flush(callback?)` | ✓ |
| `serialport.write(buffer, callback)` | `Duplex.write(chunk, callback)` | ✓ |

### 2.4 Commentaire à ajouter

Ajouter un commentaire d'une ligne près de l'import pour expliquer le choix :

```js
// serialport-rs : binding Rust (Node-API 8), requis pour Node >= 22 (notamment Node 26)
// où serialport v11 présente des blocages d'I/O série sur l'event-loop.
```

---

## Phase 3 — `test/helper.js` (mock pour les tests)

La suite de tests Jasmine injecte un `FakeSerialPort` via `options.port` dans le constructeur de `RfxCom`. Avec `serialport-rs`, le mock officiel est `SerialPortMock` (ou `MockBinding`).

**Avant :**
```js
class FakeSerialPort extends events.EventEmitter {
    constructor() { ... this.isOpen = true; ... }
    write(buffer, callback) { ... }
    flush(callback) { ... }
    close(callback) { ... }
}
module.exports = FakeSerialPort;
```

**Après (recommandé) :** utiliser `SerialPortMock` de `serialport-rs`, qui est déjà un mock complet compatible avec l'API de `SerialPort` :

```js
const { SerialPortMock } = require("serialport-rs");
module.exports = SerialPortMock;
```

**Utilisation dans les tests :** les appels `new rfxcom.RfxCom("/", { port: fakeSerialPort })` continuent de fonctionner, car `SerialPortMock` accepte une option `binding` et expose `isOpen`, `write`, `flush`, `close`.

**Alternative minimale** (si vous voulez éviter toute dépendance au mock de `serialport-rs` dans les tests) : garder `FakeSerialPort` tel quel, car `RfxCom` ne fait que duck-typage sur `write`, `flush`, `close`, `isOpen`. Le mock actuel est déjà compatible. C'est l'option la plus paresseuse et tout aussi valide.

**Ma recommandation paresseuse :** garder `test/helper.js` inchangé (le duck-typage suffit). Ne l'ajuster que si un test échoue.

---

## Phase 4 — `bin/find-rfxcom.js` (correction d'un appel probablement erroné)

Ligne 12 :
```js
rfxcom.RfxCom.list(function (err, ports) {
```

`RfxCom` n'a pas de méthode statique `list`. Il s'agit très probablement d'un appel destiné à `SerialPort.list()`.

**Après :**
```js
const { SerialPort } = require("serialport-rs");
// ...
SerialPort.list().then(ports => { ... }).catch(err => { ... });
```

Note : l'API de `serialport-rs` pour `SerialPort.list()` retourne une **promesse**, pas un callback. Il faut réécrire ce bloc en conséquence (`.then()` / `async/await`).

---

## Phase 5 — Installation et exécution des tests

```bash
# Dans /opt/projects/github/rfxcom2mqtt/node-rfxcom
rm -rf node_modules package-lock.json
npm install
npm test
```

**Vérifications attendues :**
1. `npm install` réussit (téléchargement du prébuild natif Rust pour votre plateforme, ou compilation locale si aucun prébuild n'est disponible).
2. `npm test` passe (toute la suite Jasmine, ~30 fichiers de spec).
3. Aucune erreur `TypeError: SerialPort is not a constructor` ni `Cannot find module 'serialport'`.

---

## Phase 6 — Test d'intégration avec un vrai RFXcom (si disponible)

Si vous avez un RFXtrx branché :

```bash
node bin/find-rfxcom.js /dev/ttyUSB0   # ou le port approprié
```

Vérifier que :
- La détection du périphérique fonctionne (`SerialPort.list()`).
- L'initialisation (`initialise()`) aboutit à un événement `status` avec `firmwareVersion`.
- L'envoi de commandes (`lighting1`, `blinds1`, etc.) produit les octets attendus sur le port.

---

## Risques connus et points de vigilance

| Risque | Détail | Atténuation |
|--------|--------|-------------|
| **Node >= 22 requis** | `serialport-rs` refuse Node < 22. `node-rfxcom` demandait `>=14.21.2`. | Mettre à jour `engines.node` et documenter que Node 20+ n'est plus supporté. |
| **`lock: false` sur Windows** | `serialport-rs` rejette `lock: false` sur Windows. | Ne pas passer `lock` (Option A ci-dessus), ou le conditionner à `platform !== "win32"`. |
| **`find-rfxcom.js` cassé** | `RfxCom.list()` n'existe pas. | Remplacer par `SerialPort.list()` (promesse). |
| **Pas de prébuild natif** | Si votre plateforme/arch n'a pas de prébuild, `npm install` compile du Rust localement (besoin de `rustc`, `cargo`, `node-gyp`). | Prévoir un temps d'installation plus long ou utiliser une plateforme supportée (Linux x64/ARM64, macOS, Windows). |
| **Comportement de `write`** | `serialport-rs` utilise une file d'attente d'écriture avec backpressure ; le callback de `write` indique l'acceptation, pas la sortie physique UART. | Aucun changement de code nécessaire, mais savoir qu'un write "réussi" ne signifie pas encore "physiquement envoyé". |
| **Tests avec mock** | `FakeSerialPort` est un duck-type ; s'il manque une méthode appelée par `serialport-rs` en interne, un test peut échouer. | Garder le mock actuel ; si échec, basculer sur `SerialPortMock` de `serialport-rs`. |

---

## Ce qui n'a pas été vérifié (à valider après exécution)

1. Que `serialport-rs` v1.3.0 propose un prébuild natif pour votre système (arch/OS) — sinon compilation Rust requise.
2. Que la suite de tests Jasmine passe entièrement avec le nouveau binding (ou le mock existant).
3. Que `bin/find-rfxcom.js` fonctionne après remplacement de `RfxCom.list()` par `SerialPort.list()`.
4. Le comportement sur Windows avec `lock: false` (si vous conservez cette option).

---

## Ordre d'exécution résumé

1. Forker le repo (optionnel mais recommandé).
2. Modifier `package.json` (dépendance + engines).
3. Modifier `lib/rfxcom.js` (import + option `lock`).
4. (Optionnel) Adapter `bin/find-rfxcom.js` pour `SerialPort.list()`.
5. `rm -rf node_modules package-lock.json && npm install && npm test`.
6. Tester avec un vrai RFXcom si disponible.
7. Publier votre fork sous une nouvelle version.
