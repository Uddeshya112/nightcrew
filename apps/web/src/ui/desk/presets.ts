/** Starting points for a new channel. Everything can be changed in Settings. */
export const PRESETS = {
  horror: {
    name: 'Hindi horror stories',
    profile: {
      niche: 'Hindi horror animation, original suspense stories',
      keywords: 'horror story hindi, bhoot ki kahani, horror animation hindi, डरावनी कहानी',
      rules:
        '- One continuous story, never Part 1 / Part 2\n- Heavy suspense and one big twist\n- Fully original, never copied from a channel or film\n- Must make sense to viewers outside India',
      style: '2D illustrated horror animation, dark cinematic lighting',
      language: 'Hindi',
    },
  },
  mythology: {
    name: 'Hindi mythology',
    profile: {
      niche: 'Hindi mythology animation',
      keywords: 'पौराणिक कथा, mythology animation hindi, devi mahatmya, mahabharat story',
      rules:
        '- Follow the scriptures, and say so where versions differ\n- Show gods and goddesses with respect\n- Original script and visuals',
      style: '2D illustrated mythology animation, rich colours',
      language: 'Hindi',
    },
  },
} as const;
