# Smart10

Adaptación web/mobile del juego de mesa **Smart10** (SD Games). Multijugador
_pass-and-play_ en un solo dispositivo compartido, sin backend: es un sitio
estático servido por Firebase Hosting.

- **Código** en inglés; **interfaz** en español (todos los textos viven en
  `src/i18n/strings.ts`).
- React 19 + Vite + TypeScript + Tailwind CSS 4, con Vitest para las pruebas.

## Cómo se juega

Cada carta tiene una pregunta y **10 respuestas**: algunas correctas, otras
trampa. En tu turno podés:

- **Tocar una opción**: si es correcta sumás 1 punto _pendiente_ y el turno
  pasa al siguiente jugador; si es incorrecta perdés todos los puntos
  pendientes de la ronda y quedás afuera.
- **¡Me planto!**: guardás (bancás) tus puntos pendientes en tu puntaje
  permanente y quedás afuera de la ronda.

La ronda termina cuando todos los jugadores quedaron afuera (se plantaron o
fallaron) o cuando se destaparon las 10 opciones. Nadie sabe cuántas
respuestas correctas quedan, así que la decisión de plantarse o arriesgar
otra es parte del juego: recién al terminar la ronda se revelan todas las
respuestas. Gana quien primero llega al puntaje objetivo (10, 15 o 20; por
defecto 15) al finalizar una ronda. Si hay empate en la cima, se juega una
carta de desempate.

## Desarrollo

```bash
npm install
npm run dev      # servidor de desarrollo
npm test         # pruebas (lógica de juego + integridad del dataset)
npm run test:layout # ninguna respuesta cortada en pantallas de celular (usa Chrome)
npm run test:online # partidas en línea con cortes y recargas (usa Chrome, Java y los emuladores)
npm run lint     # ESLint
npm run build    # type-check + build de producción a dist/
```

En desarrollo la app usa los **emuladores** de Firebase, nunca los datos reales.
El modo local funciona sin ellos; para probar el modo en línea, corré
`npm run emulators` en otra terminal. Para apuntar a producción a propósito:
`VITE_USE_PROD_FIREBASE=true npm run dev`.

## Datos

Las cartas están en `data/*.json` (contenido en español). El esquema y los
tipos están en `data/types.ts`; `data/dataset.test.ts` valida cada dataset
registrado automáticamente. Hay dos tipos de carta:

- **boolean** (por defecto): 10 opciones, cada una correcta o incorrecta; el
  juego valida el toque. Requiere al menos una correcta y una incorrecta.
- **answer** (`"type": "answer"`): opciones con una respuesta oculta que el
  jugador dice en voz alta; la mesa decide si acertó (auto-evaluación).

Para agregar preguntas, sumá objetos al arreglo `cards`. Para authoring guiado
(tipos, reglas, y cómo registrar un dataset nuevo) usá la skill
`.claude/skills/create-cards`.

## Arquitectura

- `src/game/logic.ts` — reducer puro con toda la máquina de estados (turnos,
  rondas, puntajes, detección de ganador). Testeado en `logic.test.ts`.
- `src/game/deck.ts` — mezcla (Fisher-Yates, con rng inyectable para tests) y
  acceso a las cartas.
- `src/screens/` — pantallas de setup, juego y resultados.
- `src/components/` — peg de opción, tabla de puntajes, banner de turno y
  overlay de traspaso del dispositivo.

## Despliegue (Firebase Hosting)

1. El id del proyecto está configurado en `.firebaserc` como `smart10-cb385`.
2. Autenticá si hace falta: `npx -y firebase-tools@latest login`.
3. Compilá y desplegá:

```bash
npm run build
npx -y firebase-tools@latest deploy --only hosting,database,firestore:rules
```

## Editar cartas

`/?review=1` permite editar o deshabilitar cartas, solo a cuentas autorizadas:

1. En la consola de Firebase, activá Google en Authentication → Sign-in method.
2. Entrá a `/?review=1` con tu cuenta de Google y copiá el ID que muestra.
3. En Firestore, creá un documento con ese ID en la colección `admins` (puede
   quedar sin campos).


`firebase.json` sirve `dist/` con reescritura SPA a `/index.html`.
