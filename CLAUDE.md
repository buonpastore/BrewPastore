# Pastorizia (ex BrewPastore) — istruzioni per le modifiche

- **Versione beta**: a OGNI modifica pubblicata aggiungere una voce IN CIMA a `CHANGELOG` in `src/version.ts`,
  con versione precedente + 0,001 (es. 0.045 → 0.046), data e ora italiane (gg/mm/aaaa hh:mm) e una descrizione
  breve in italiano, comprensibile a chi usa l'app. Alla 1.0 si esce dalla beta.
- Lingua dell'interfaccia e dei testi: italiano.
- Tema «pascolo» (dall'etichetta ricamata Goodsheperdbeer): tela crema, testi verde oliva scuro, bordi a punto cucito
  (bordo pieno + cucitura tratteggiata `outline: dashed`), barre con corda verde intrecciata, titoli in Bree Serif,
  frasi a mano in Caveat; variante «Pascolo di notte» scura con gli stessi fili.
  Mai forme a ovale o a pillola (`border-radius: 999px`) su schede, menu, selettori e pulsanti: angoli arrotondati normali
  (`var(--r)`); il cerchio (`50%`) solo per bottoni tondi a misura fissa (+ e −, icone, foto).
  Accenti (variabili invariate): giallo sole (`--gold`), verde prato (`--teal`), terracotta (`--magenta`),
  fiordaliso (`--violet`) e verde luppolo (`--hop`). Nelle serie (menu, pulsanti, stati, schede, birre) l'ordine è sempre
  giallo sole, verde prato, terracotta, fiordaliso, verde luppolo; dalla sesta voce si ricomincia (vedi `ACCENTS` in `src/lib.ts`).
  Eccezione: le categorie di ingredienti hanno colori propri (`src/categories.ts`, variabili `--cat-*`):
  malti giallino, luppoli verdino, lieviti rosso, bottiglie verde scuro, ecc.
- Le modifiche al database vanno in un nuovo file `supabase/migrations/00NN_*.sql` (mai modificare quelli già eseguiti).
  Dopo averle provate, le applica Claude con il connettore Supabase (progetto `yfinekpfymzpfhrlfpkz`, `apply_migration`
  con lo stesso nome del file); allo stesso modo pubblica le Edge Functions di `supabase/functions/`.
  Se il connettore non è disponibile, l'utente le esegue a mano nello SQL Editor di Supabase.
- Prima di pubblicare: `npx tsc --noEmit -p .` e `npm run build` senza errori.
- Eventi (Attività → Eventi): l'elenco è nel file `public/eventi.json`, aggiornato ogni giorno da un'attività pianificata
  che cerca eventi a tema birra in Umbria e Centro Italia. Il solo aggiornamento di `public/eventi.json` non richiede
  una voce nel `CHANGELOG` né il cambio di versione.
