<script lang="ts">
  // Notiz oder Foto als Tagesaufgabe (Phase 9). Wer beiträgt, legt die Aufgabe fest: einer oder beide. Bei beiden
  // sieht jeder den Beitrag des anderen erst, wenn beide abgeschickt haben; sonst sieht ihn der andere sofort.
  // Abgeschickt ist endgültig (Wunsch des Nutzers). Was gerade entsteht, übersteht ein Beenden der App: das Foto im
  // Fotospeicher des Geräts, Text und Verweis im Entwurf (Settings.draft) – auch über eine Ablehnung hinaus.
  import type { ShareTask } from '../../../shared/content-schema.ts';
  import { LIMITS } from '../../../shared/limits.ts';
  import type { ActiveTaskView, PhotoRef, ShareEntry, Slot } from '../../../shared/model.ts';
  import { playSound } from '../../lib/audio.ts';
  import { PhotoError, shrinkPhoto } from '../../lib/photo.ts';
  import { newPhotoId, photos } from '../../lib/photos.svelte.ts';
  import { dispatch, session, updateSettings } from '../../lib/session.svelte.ts';
  import { taskSent } from '../../lib/tasks.ts';
  import Photo from './Photo.svelte';

  let { task, spec, you, partner }: { task: ActiveTaskView; spec: ShareTask; you: Slot; partner: string } = $props();

  const progress = $derived(task.progress.type === 'share' ? task.progress : null);
  const mine = $derived<ShareEntry | null>(progress?.mine ?? null);
  // Wer beiträgt, steht seit dem Erscheinen der Aufgabe im Fortschritt; die Inhalte nur, solange es ihn nicht gibt.
  const contributes = $derived(progress ? progress.contributors.includes(you) : spec.doer === 'both' || spec.doer === you);
  const both = $derived(progress ? progress.contributors.length === 2 : spec.doer === 'both');
  const sent = $derived(taskSent(session.queued, 'share.submit', spec.id));
  const photoTask = $derived(spec.kind === 'photo');
  const maxLength = $derived(photoTask ? LIMITS.captionLength : LIMITS.noteLength);

  // Entwurf: Text und Verweis aufs Foto. Das Bild selbst liegt im Fotospeicher, der Entwurf bleibt klein.
  interface Entered {
    text: string;
    photo: PhotoRef | null;
  }
  function restored(): Entered {
    const draft = session.settings.draft;
    const value = draft?.taskId === spec.id ? (draft.value as Partial<Entered> | null) : null;
    const photo = value?.photo;
    const valid = photo && typeof photo.id === 'string' && Number.isInteger(photo.width) && Number.isInteger(photo.height) ? { id: photo.id, width: photo.width, height: photo.height } : null;
    return { text: typeof value?.text === 'string' ? value.text : '', photo: photoTask ? valid : null };
  }
  let entered = $state(restored());
  const keep = (): Promise<void> => updateSettings({ draft: { taskId: spec.id, value: $state.snapshot(entered) } });

  // Ein wiederhergestelltes Foto gilt nur, wenn es im Fotospeicher liegt.
  $effect(() => {
    const id = entered.photo?.id;
    if (!id) return;
    void photos.read(id).then((jpeg) => {
      if (jpeg === null && entered.photo?.id === id) entered.photo = null;
    });
  });

  let preparing = $state(false);
  let problem = $state('');
  let input = $state<HTMLInputElement>();

  async function chosen(): Promise<void> {
    const file = input?.files?.[0];
    if (input) input.value = '';
    if (!file) return;
    problem = '';
    preparing = true;
    try {
      const shrunk = await shrinkPhoto(file);
      const id = newPhotoId();
      // Reihenfolge, damit ein Beenden durch iOS nie auf ein fehlendes Foto zeigt: erst das Bild sichern, dann den
      // Entwurf darauf zeigen lassen, erst danach das ersetzte Foto löschen.
      await photos.keep(id, shrunk.jpeg);
      const replaced = entered.photo?.id ?? null;
      entered.photo = { id, width: shrunk.width, height: shrunk.height };
      await keep();
      if (replaced) await photos.forget(replaced);
    } catch (error) {
      if (!(error instanceof PhotoError)) console.error(error);
      problem = error instanceof PhotoError ? error.message : "This photo can't be used. Try another one.";
    } finally {
      preparing = false;
    }
  }

  const text = $derived(entered.text.trim());
  const ready = $derived(photoTask ? entered.photo !== null && text.length <= LIMITS.captionLength : text.length > 0 && text.length <= LIMITS.noteLength);

  // Bis die Abgabe in der Warteschlange liegt, vergehen zwei Zugriffe auf IndexedDB (Foto lesen, Aktion sichern):
  // So lange ist "Send" gesperrt, sonst reiht ein zweites Tippen eine zweite Abgabe ein.
  let sending = $state(false);

  async function send(): Promise<void> {
    if (!ready || sending) return;
    sending = true;
    try {
      await sendNow();
    } finally {
      sending = false;
    }
  }

  async function sendNow(): Promise<void> {
    problem = '';
    if (photoTask) {
      const ref = entered.photo!;
      const jpeg = await photos.read(ref.id);
      if (!jpeg) {
        entered.photo = null;
        problem = 'The photo is gone from this phone. Please choose it again.';
        return;
      }
      playSound('solve');
      await dispatch({ type: 'share.submit', taskId: spec.id, text: text || null, photo: { ...ref, jpeg } });
    } else {
      playSound('solve');
      await dispatch({ type: 'share.submit', taskId: spec.id, text, photo: null });
    }
  }
</script>

<section class="panel" aria-labelledby="task-title" data-testid="task" data-task={spec.id} data-type="share" data-kind={spec.kind}>
  <p class="eyebrow">{photoTask ? 'A photo' : 'A note'}</p>
  <h2 id="task-title">{spec.title}</h2>
  <p class="what">{spec.prompt}</p>

  {#if both}
    <p class="note">Both of you send one. You see each other's once you're both in.</p>
  {:else if contributes}
    <p class="note">This one is yours. {partner} sees it as soon as you send it.</p>
  {:else}
    <p class="note" data-testid="task-for-partner">{partner} sends this one to you. It shows up here once it's sent.</p>
  {/if}

  {#if contributes}
    {#if mine}
      <!-- Abgeschickt: der eigene Beitrag, wie der Server ihn bestätigt hat. -->
      <div class="entry" data-testid="share-mine">
        {#if mine.photo}<Photo photo={mine.photo} alt="Your photo" />{/if}
        {#if mine.text}<p class="text">{mine.text}</p>{/if}
      </div>
      <p class="note" data-testid="task-waiting">Sent. {partner}'s shows up here once {partner} has sent theirs.</p>
    {:else if sent}
      <div class="entry">
        {#if entered.photo}<Photo photo={entered.photo} alt="Your photo" />{/if}
        {#if text}<p class="text">{text}</p>{/if}
      </div>
      <p class="note" data-testid="task-sent">Saved on this phone. It's on its way.</p>
    {:else}
      {#if progress?.theirsSubmitted}<p class="note" data-testid="partner-in">{partner} has already sent theirs.</p>{/if}

      {#if photoTask}
        <input bind:this={input} class="file" type="file" accept="image/*" aria-label="Photo" onchange={chosen} />
        {#if entered.photo}
          <Photo photo={entered.photo} alt="The photo you chose" />
        {/if}
        <div class="row">
          <button type="button" class={entered.photo ? 'quiet' : ''} disabled={preparing} onclick={() => input?.click()}>
            {preparing ? 'Getting the photo ready …' : entered.photo ? 'Choose another' : 'Choose a photo'}
          </button>
        </div>
        <label data-testid="share-text">
          Add a line (optional)
          <input type="text" maxlength={maxLength} autocomplete="off" value={entered.text} oninput={(event) => { entered.text = event.currentTarget.value; void keep(); }} />
        </label>
      {:else}
        <label data-testid="share-text">
          Your note
          <!-- Gesichert wird bei jedem Zeichen: Wechselt man mitten im Schreiben in den Messenger, beendet iOS die App. -->
          <textarea rows="5" maxlength={maxLength} value={entered.text} oninput={(event) => { entered.text = event.currentTarget.value; void keep(); }}></textarea>
        </label>
      {/if}
      <p class="problem" role="alert" data-testid="share-problem">{problem}</p>
      <p class="note">Once sent, it can't be changed.</p>
      <div class="row">
        <button type="button" disabled={!ready || preparing || sending} onclick={send}>{sending ? 'Sending …' : 'Send'}</button>
      </div>
    {/if}
  {/if}
</section>

<style>
  .what {
    font-size: 1.1rem;
  }

  .entry {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .text {
    margin: 0;
    font-family: var(--font-title);
    font-size: 1.15rem;
    color: var(--petrol);
    white-space: pre-line;
  }

  /* Das Dateifeld bleibt für Tastatur und Tests erreichbar, zu sehen ist nur der Knopf (wie bei der Sicherung). */
  .file {
    position: absolute;
    width: 1px;
    height: 1px;
    min-height: 0;
    padding: 0;
    border: 0;
    opacity: 0;
    pointer-events: none;
  }
</style>
