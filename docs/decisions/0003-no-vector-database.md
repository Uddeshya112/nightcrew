# No vector database

One channel has hundreds of memories, not millions. Comparing them all in the app takes milliseconds, so an index would add an extension and a migration path for no gain.

Vectors are optional. Recall and the check for retold stories work on shared words, weighted by rarity, in any script. Gemini's embeddings, cut to 768 numbers, are added when a key is there. Vectors from different models are never mixed: a new model means computing them again.

Reconsider this at tens of thousands of memories per channel.
