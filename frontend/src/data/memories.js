/**
 * YOUR PHOTOS
 *
 * 1. Drop pictures into  src/assets/photos/  named  photo-1.jpg, photo-2.jpg ...
 *    (.jpg .jpeg .png .webp and .avif all work, any size, any shape)
 * 2. That's it. Each picture replaces the painting with the same number.
 *
 * Edit the captions below. To add a memory, copy a line and use the next
 * number. To remove one, delete its line. The gallery resizes itself.
 *
 * focus (optional): which part of the photo to keep when it is cropped to
 * the square frame, as 'x% y%'. '50% 20%' keeps faces near the top.
 * art: the painting shown until a photo exists
 *      (moonrise, paperplane, rain, lights, sea, meadow)
 */

export const memories = [
  {
    photo: "photo-1",
    caption: "Some moments don't need a reason to be remembered.",
    focus: '50% 40%',
    art: 'moonrise',
  },
  {
    photo: 'photo-2',
    caption: 'Little conversations, unexpected smiles and beautiful memories.',
    focus: '50% 40%',
    art: 'lights',
  },
  {
    photo: 'photo-3',
    caption: 'Maybe ordinary moments are not so ordinary after all.',
    focus: '50% 40%',
    art: 'paperplane',
  },
  {
    photo: 'photo-4',
    caption: 'The kind of day I would happily live twice.',
    focus: '50% 40%',
    art: 'sea',
  },
  {
    photo: 'photo-5',
    caption: 'Nothing special happened. I still think about it.',
    focus: '50% 40%',
    art: 'rain',
  },
  {
    photo: 'photo-6',
    caption: 'Saving this space for a memory we have not made yet.',
    focus: '50% 40%',
    art: 'meadow',
  },
]
