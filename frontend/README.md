# A Little Universe

A New Year 2027 experience: one continuous flight through seven scenes.

## See it

In a terminal, from this `frontend` folder:

```
npm install
npm run dev
```

Open the address it prints. For sound, click **Enter Your Universe**: browsers only allow music after a click.

## Add your photos

Put them in `src/assets/photos/`, named by number:

```
photo-1.jpg
photo-2.jpg
photo-3.jpg
```

Each one replaces the painting with the same number. JPG, PNG, WebP and AVIF work, at any size or shape.
iPhone `.HEIC` files don't work in browsers, so export those as JPG first.

Captions are in `src/data/memories.js`. Add or delete a line there and the gallery resizes itself.
If a face gets cropped, change `focus` for that photo: `'50% 20%'` keeps the top, `'50% 80%'` the bottom.

## Change the words

Everything else is in `src/data/content.js`, including two optional extras that start empty:

- `NAME`: greets them by name in the opening scene
- `letter.signature`: your name at the end of the letter

## Use your own music

The piano score plays live in the browser, so there is no audio file. To use a song instead, save it as
`src/assets/audio/music.mp3`.

## Send it

```
npm run build
```

This creates a `dist` folder, which is the finished website. Drag that folder onto
<https://app.netlify.com/drop> to get a link you can send. After any change, build and upload again.

Anyone with the link can open it, photos included. Search engines are asked not to list it.

## Where things are

```
src/data/         words, captions
src/assets/       photos, music
src/components/   one file per chapter
src/scenes/       the 3D world
src/animations/   text animations
src/lib/          scroll, sound, device checks
```

Add `?quality=low` or `?quality=high` to the address to compare the phone and desktop versions.
