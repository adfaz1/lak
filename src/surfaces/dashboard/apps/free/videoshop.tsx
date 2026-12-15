// Shoppable videos & stories settings (`#/dashboard/apps/free/videoshop`): upload short clips (type, size, length and
// shape checked in the browser), pick or capture a cover frame, tag 1–4 products per clip, order them, hide or delete,
// add an outbound TikTok/Instagram link, and choose the placements. The preview opens the real store player (adds in
// the preview do not touch the bag). Clips are kept in this browser only (no server in this preview). Results: plays,
// watched to the end and adds to bag from a video, counted from this session's store visits.
import { useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, Camera, Clapperboard, Eye, EyeOff, Film, Link2, Play, Plus, Trash2, TriangleAlert, Upload, X } from 'lucide-react';
import { useLang } from '../../../../core/lang';
import { Badge, Button, Card, CardHeader, ProductImage, cn, useTx } from '../../../../ds/ui';
import { Alert, Field, Input, Modal, Simulated, useToast } from '../../../../ds/kit';
import { logAction, productsStore } from '../../../merchant/stores';
import { listPhoto } from '../../products/model';
import { useCatalog } from '../../../storefront/data';
import { AppLayout, AppSaveBar, PreviewFrame, Results, useAppDraft } from './store-kit';
import { ProductPicker, ToggleRow } from './product-kit';
import {
  ACCEPT, BLOCKING, MAX_MB, MAX_PRODUCTS, MAX_SECONDS, MAX_TOTAL_MB, MAX_VIDEOS, VIDEO_DEFAULTS, clipProblem, clock, fileProblem, mb, moveVideo, shapeOf, socialLink, videoIssues, videoProblems, videoStats, videosFor,
  type ClipProblem, type FileProblem, type SettingsError, type ShopVideo, type VideoIssue, type VideoSettings,
} from './videoshop-model';
import { grab, pruneClips, putClip, readClip, useClips } from './videoshop-media';
import { StoryPlayer, videoLog } from './videoshop-store';
import type { FreeAppId } from './registry';

const newId = () => `v${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

export default function VideoShopScreen({ id }: { id: FreeAppId }) {
  const tx = useTx();
  const { lang } = useLang();
  const toast = useToast();
  const clips = useClips();
  const catalog = useCatalog();
  const sells = new Set(catalog.map((p) => p.id));
  const all = productsStore.use();
  const hasFile = (vid: string) => !!clips.urls[vid];
  const d = useAppDraft<VideoSettings>(id, VIDEO_DEFAULTS, (x) => (clips.loaded ? videoProblems(x, (p) => sells.has(p), hasFile) : []));
  const s = d.draft;
  const videos = s.videos ?? [];
  const errs = d.errs as SettingsError[];
  const log = videoLog.use();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [rejected, setRejected] = useState<{ name: string; why: FileProblem | ClipProblem }[]>([]);
  const [over, setOver] = useState(false);
  const [tagFor, setTagFor] = useState<string | null>(null);
  const [coverFor, setCoverFor] = useState<string | null>(null);
  const [delFor, setDelFor] = useState<string | null>(null);
  const [play, setPlay] = useState<number | null>(null);
  const [notKept, setNotKept] = useState(false);

  // Clips no saved or draft video uses any more are dropped from the browser's storage.
  const keepKey = [...new Set([...(d.saved.videos ?? []), ...videos].map((v) => v.id))].sort().join(',');
  useEffect(() => { if (clips.loaded) void pruneClips(new Set(keepKey ? keepKey.split(',') : [])); }, [keepKey, clips.loaded]);

  const setVideos = (next: ShopVideo[]) => d.set({ videos: next });
  const patch = (vid: string, p: Partial<ShopVideo>) => setVideos(videos.map((v) => (v.id === vid ? { ...v, ...p } : v)));
  const used = { bytes: videos.reduce((n, v) => n + v.file.bytes, 0), count: videos.length };

  const addFiles = async (files: FileList | File[]) => {
    const list = [...files];
    if (!list.length) return;
    const bad: { name: string; why: FileProblem | ClipProblem }[] = [];
    const added: ShopVideo[] = [];
    let room = { ...used };
    for (const f of list) {
      const p = fileProblem(f, room);
      if (p) { bad.push({ name: f.name, why: p }); continue; }
      setBusy(f.name);
      let info: Awaited<ReturnType<typeof readClip>>;
      try { info = await readClip(f); } catch { bad.push({ name: f.name, why: 'unreadable' }); continue; }
      const cp = clipProblem(info.duration, info.w, info.h);
      if (cp) { bad.push({ name: f.name, why: cp }); continue; }
      const vid = newId();
      const { kept } = await putClip(vid, f);
      if (!kept) setNotKept(true);
      added.push({ id: vid, title: '', file: { name: f.name, type: f.type || 'video/mp4', bytes: f.size, w: info.w, h: info.h, duration: info.duration }, cover: info.cover, products: [], link: '', on: true, added: Date.now() });
      room = { bytes: room.bytes + f.size, count: room.count + 1 };
    }
    setBusy(null);
    setRejected(bad);
    if (added.length) {
      d.set({ videos: [...videos, ...added] });
      toast({ tone: 'ok', text: tx(`أُضيف ${added.length} فيديو. اربط كلًا منها بمنتجاته ثم احفظ.`, `${added.length} video(s) added. Tag their products, then save.`) });
      setTagFor(added[0].id);
    }
  };

  const issueText: Record<VideoIssue, string> = {
    'too-many': tx(`حتى ${MAX_PRODUCTS} منتجات لكل فيديو`, `Up to ${MAX_PRODUCTS} products per video`),
    'no-products': tx('بلا منتجات: يظهر كقصة فقط، ولا يظهر في صفحات المنتجات', 'No products: shows as a story only, not on product pages'),
    gone: tx('منتج مربوط محذوف أو غير معروض: أُخفي من الفيديو', 'A tagged product was deleted or is hidden: it’s left out'),
    'bad-link': tx('الرابط ليس رابط فيديو تيك توك أو إنستغرام', 'Not a TikTok or Instagram video link'),
    'missing-file': tx('ملف الفيديو غير موجود في هذا المتصفح: ارفعه من جديد', 'The video file isn’t in this browser: upload it again'),
  };
  const whyText: Record<FileProblem | ClipProblem, string> = {
    type: tx('الصيغة غير مدعومة (MP4 أو WebM أو MOV فقط)', 'Unsupported format (MP4, WebM or MOV only)'),
    size: tx(`أكبر من ${MAX_MB} ميغابايت`, `Larger than ${MAX_MB} MB`),
    total: tx(`تجاوز المساحة المتاحة (${MAX_TOTAL_MB} ميغابايت لكل الفيديوهات)`, `Over the space available (${MAX_TOTAL_MB} MB for all videos)`),
    count: tx(`الحد ${MAX_VIDEOS} فيديو`, `Limit is ${MAX_VIDEOS} videos`),
    unreadable: tx('تعذّرت قراءة الفيديو (ملف تالف أو ترميز لا يدعمه المتصفح)', 'Couldn’t read the video (damaged file or a codec the browser can’t play)'),
    long: tx(`أطول من ${MAX_SECONDS} ثانية`, `Longer than ${MAX_SECONDS} seconds`),
  };
  const errText: Record<SettingsError, string> = { where: tx('اختر مكانًا واحدًا على الأقل', 'Choose at least one place'), video: tx('صحّح الفيديو المعلَّم بالأحمر', 'Fix the video marked in red') };

  const stats = videoStats(log, d.saved.videos ?? []);
  const live = (d.saved.videos ?? []).filter((v) => v.on && hasFile(v.id)).length;
  const pctTxt = (x: number | null) => (x === null ? '—' : `${Math.round(x * 100)}${lang === 'ar' ? '٪' : '%'}`);
  const nameOf = (pid: string) => all.find((p) => p.id === pid)?.name[lang];

  const results = (
    <Results items={[
      { label: tx('فيديوهات معروضة', 'Videos live'), value: live, hint: tx('ظاهرة ومحفوظة ولها ملف', 'Shown, saved and with a file') },
      { label: tx('مرات التشغيل', 'Plays'), value: stats.plays, sim: true },
      { label: tx('شوهد للنهاية', 'Watched to the end'), value: pctTxt(stats.completion), hint: tx('من مرات التشغيل، عند ٩٥٪ من المدة', 'Of plays, at 95% of the length'), sim: true },
      { label: tx('أُضيف للحقيبة من فيديو', 'Added to bag from a video'), value: stats.adds, sim: true },
    ]} />
  );

  const tagVideo = videos.find((v) => v.id === tagFor);
  const coverVideo = videos.find((v) => v.id === coverFor);
  const delVideo = videos.find((v) => v.id === delFor);

  const settings = (
    <>
      <Card aria-labelledby="vs-up">
        <CardHeader id="vs-up" title={tx('الفيديوهات', 'Videos')} hint={tx('يُحفظ الملف في هذا المتصفح فقط في هذه المعاينة؛ لا يُرفع لخادم.', 'In this preview the file stays in this browser; nothing is uploaded to a server.')} action={<Simulated />} />
        <div className="space-y-3 px-5 pb-5">
          <div onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={(e) => { e.preventDefault(); setOver(false); void addFiles(e.dataTransfer.files); }}
            className={cn('flex flex-col items-center gap-2 rounded-2xl border-2 border-dashed px-4 py-6 text-center', over ? 'border-brand-500 bg-brand-500/5' : 'border-border')}>
            <Clapperboard className="size-7 text-muted" aria-hidden="true" />
            <p className="text-sm font-medium text-fg">{tx('اسحب الفيديوهات هنا أو اخترها من جهازك', 'Drop videos here or pick them from your device')}</p>
            <p className="text-xs text-muted">{tx(`MP4 أو WebM أو MOV · حتى ${MAX_SECONDS} ثانية و${MAX_MB} ميغابايت · الأفضل عمودي 9:16`, `MP4, WebM or MOV · up to ${MAX_SECONDS}s and ${MAX_MB} MB · vertical 9:16 works best`)}</p>
            <Button size="sm" onClick={() => input.current?.click()} disabled={!!busy}><Upload className="size-4" aria-hidden="true" />{busy ? tx('جارٍ قراءة الفيديو…', 'Reading the video…') : tx('اختر فيديو', 'Choose video')}</Button>
            <input ref={input} type="file" accept={[...ACCEPT, '.mp4,.webm,.mov,.m4v'].join(',')} multiple className="sr-only" tabIndex={-1} aria-label={tx('ملف الفيديو', 'Video file')} data-testid="vs-file"
              onChange={(e) => { const f = e.target.files; if (f) void addFiles(f); e.target.value = ''; }} />
            <p className="text-[11px] text-subtle">{tx('المستخدم', 'Used')} <bdi dir="ltr">{mb(used.bytes)} / {MAX_TOTAL_MB} MB</bdi> · {tx('الفيديوهات', 'videos')} <bdi dir="ltr">{used.count} / {MAX_VIDEOS}</bdi></p>
          </div>
          {busy && <p role="status" className="text-xs text-muted">{tx(`جارٍ قراءة «${busy}»…`, `Reading “${busy}”…`)}</p>}
          {rejected.length > 0 && (
            <Alert tone="bad" title={tx('لم نُضف هذه الملفات', 'These files weren’t added')}>
              <ul className="space-y-0.5">{rejected.map((r, k) => <li key={k}><bdi>{r.name}</bdi>: {whyText[r.why]}</li>)}</ul>
            </Alert>
          )}
          {notKept && <Alert tone="warn" title={tx('لا مساحة لحفظ الفيديو في المتصفح', 'No room to keep the video in this browser')}>{tx('سيعمل حتى تعيد تحميل الصفحة ثم يختفي. احذف فيديوهات قديمة أو استخدم ملفًا أصغر.', 'It works until you reload the page, then it’s gone. Delete older videos or use a smaller file.')}</Alert>}
          {!videos.length ? (
            <p className="rounded-xl bg-surface-2 px-4 py-6 text-center text-sm text-muted">{tx('لا فيديوهات بعد. ارفع أول فيديو قصير يعرض منتجك على الطبيعة.', 'No videos yet. Upload a first short clip showing your product for real.')}</p>
          ) : (
            <ol className="space-y-3" aria-label={tx('ترتيب الفيديوهات في المتجر', 'Video order in the store')}>
              {videos.map((v, i) => {
                const issues = clips.loaded ? videoIssues(v, (p) => sells.has(p), hasFile) : [];
                const blocking = issues.some((x) => BLOCKING.includes(x));
                const shape = shapeOf(v.file.w, v.file.h);
                const linkOk = !v.link || !!socialLink(v.link);
                return (
                  <li key={v.id} className={cn('rounded-2xl border p-3', blocking ? 'border-red-500' : 'border-border', !v.on && 'opacity-70')} data-testid="vs-row">
                    <div className="flex gap-3">
                      <button type="button" onClick={() => setPlay(i)} disabled={!hasFile(v.id)} className="relative w-16 shrink-0 overflow-hidden rounded-xl bg-neutral-800 ring-1 ring-border sm:w-20" aria-label={tx(`شغّل الفيديو ${i + 1}`, `Play video ${i + 1}`)}>
                        <span className="block aspect-[9/16]">{v.cover ? <img src={v.cover} alt="" className="absolute inset-0 size-full object-cover" /> : <Film className="absolute inset-0 m-auto size-5 text-white/70" aria-hidden="true" />}</span>
                        <Play className="absolute inset-0 m-auto size-5 fill-white text-white drop-shadow" aria-hidden="true" />
                      </button>
                      <div className="min-w-0 flex-1 space-y-2">
                        <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted">
                          <span className="font-semibold text-fg">#{i + 1}</span>
                          <bdi dir="ltr">{clock(v.file.duration)}</bdi>·<bdi dir="ltr">{mb(v.file.bytes)}</bdi>·<bdi dir="ltr">{v.file.w}×{v.file.h}</bdi>
                          {shape === 'vertical' ? <Badge tone="green">{tx('عمودي', 'Vertical')}</Badge> : shape === 'square' ? <Badge tone="gray">{tx('مربع', 'Square')}</Badge> : <Badge tone="amber">{tx('أفقي: يظهر بأشرطة سوداء على الجوال', 'Horizontal: black bars on phones')}</Badge>}
                          {!v.on && <Badge tone="gray">{tx('مخفي', 'Hidden')}</Badge>}
                        </div>
                        <Field label={tx('عنوان قصير', 'Short title')} optional>{(p) => <Input {...p} value={v.title} maxLength={40} placeholder={nameOf(v.products[0]) ?? tx('مثال: طريقة اللبس', 'e.g. How to wear it')} onChange={(e) => patch(v.id, { title: e.target.value })} />}</Field>
                        <div>
                          <p className="mb-1 text-[13px] font-semibold text-fg">{tx('المنتجات في الفيديو', 'Products in the video')} <span className="font-normal text-muted">· {v.products.length}/{MAX_PRODUCTS}</span></p>
                          <ul className="flex flex-wrap gap-1.5">
                            {v.products.map((pid) => {
                              const mp = all.find((x) => x.id === pid);
                              const gone = !sells.has(pid);
                              return (
                                <li key={pid} className={cn('inline-flex h-8 max-w-full items-center gap-1.5 rounded-full border ps-1 pe-1.5 text-xs', gone ? 'border-red-400 text-red-700 dark:text-red-300' : 'border-border text-fg')}>
                                  <ProductImage src={mp ? listPhoto(mp) : undefined} alt="" size={22} className="rounded-full" />
                                  <span className="min-w-0 truncate">{mp ? mp.name[lang] : tx('منتج محذوف', 'Deleted product')}{gone && mp ? ` · ${tx('غير معروض', 'not shown')}` : ''}</span>
                                  <button type="button" onClick={() => patch(v.id, { products: v.products.filter((x) => x !== pid) })} className="grid size-5 place-items-center rounded-full hover:bg-surface-2" aria-label={tx(`أزل ${mp?.name[lang] ?? pid}`, `Remove ${mp?.name[lang] ?? pid}`)}><X className="size-3.5" aria-hidden="true" /></button>
                                </li>
                              );
                            })}
                            <li><Button size="sm" variant="secondary" onClick={() => setTagFor(v.id)}><Plus className="size-4" aria-hidden="true" />{v.products.length ? tx('عدّل المنتجات', 'Edit products') : tx('اربط منتجات', 'Tag products')}</Button></li>
                          </ul>
                        </div>
                        <Field label={<><Link2 className="size-3.5" aria-hidden="true" />{tx('رابطه على تيك توك أو إنستغرام', 'Its TikTok or Instagram link')}</>} optional error={linkOk ? null : issueText['bad-link']}
                          hint={tx('يظهر كزر «شاهده على …» فقط. لا نستورد الفيديو من المنصة بلا ربط رسمي.', 'Shown only as a “View on …” button. We don’t import from the platform without an official connection.')}>
                          {(p) => <Input {...p} dir="ltr" value={v.link} placeholder="https://www.tiktok.com/@store/video/…" onChange={(e) => patch(v.id, { link: e.target.value })} />}
                        </Field>
                        {issues.filter((x) => x !== 'bad-link').map((x) => (
                          <p key={x} className={cn('flex items-start gap-1.5 text-xs', BLOCKING.includes(x) ? 'font-medium text-red-600 dark:text-red-400' : 'text-amber-800 dark:text-amber-300')}><TriangleAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />{issueText[x]}</p>
                        ))}
                      </div>
                    </div>
                    <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-border pt-3">
                      <Button size="sm" variant="ghost" onClick={() => setVideos(moveVideo(videos, i, -1))} disabled={i === 0} aria-label={tx(`انقل الفيديو ${i + 1} للأعلى`, `Move video ${i + 1} up`)}><ArrowUp className="size-4" aria-hidden="true" /></Button>
                      <Button size="sm" variant="ghost" onClick={() => setVideos(moveVideo(videos, i, 1))} disabled={i === videos.length - 1} aria-label={tx(`انقل الفيديو ${i + 1} للأسفل`, `Move video ${i + 1} down`)}><ArrowDown className="size-4" aria-hidden="true" /></Button>
                      <Button size="sm" variant="ghost" onClick={() => setCoverFor(v.id)} disabled={!hasFile(v.id)}><Camera className="size-4" aria-hidden="true" />{tx('الغلاف', 'Cover')}</Button>
                      <Button size="sm" variant="ghost" onClick={() => patch(v.id, { on: !v.on })}>{v.on ? <EyeOff className="size-4" aria-hidden="true" /> : <Eye className="size-4" aria-hidden="true" />}{v.on ? tx('أخفِ', 'Hide') : tx('أظهر', 'Show')}</Button>
                      <Button size="sm" variant="ghost" className="ms-auto text-red-600 dark:text-red-400" onClick={() => setDelFor(v.id)}><Trash2 className="size-4" aria-hidden="true" />{tx('احذف', 'Delete')}</Button>
                    </div>
                  </li>
                );
              })}
            </ol>
          )}
        </div>
      </Card>

      <Card aria-labelledby="vs-where">
        <CardHeader id="vs-where" title={tx('أين تظهر', 'Where they show')} />
        <div className="space-y-2 px-5 pb-5">
          <ToggleRow label={tx('شريط القصص أعلى الرئيسية', 'Stories strip at the top of the home page')} checked={s.home} onChange={(v) => d.set({ home: v })} />
          <ToggleRow label={tx('«شاهد المنتج» في صفحة المنتج', '“Watch it” on the product page')} hint={tx('في صفحة كل منتج مربوط بالفيديو', 'On the page of each product tagged in the video')} checked={s.product} onChange={(v) => d.set({ product: v })} />
          <ToggleRow label={tx('شريط القصص في صفحات التصنيفات', 'Stories strip on category pages')} checked={s.listing} onChange={(v) => d.set({ listing: v })} />
          {errs.includes('where') && <p className="text-xs font-medium text-red-600 dark:text-red-400">{errText.where}</p>}
          <ToggleRow label={tx('انتقل للفيديو التالي تلقائيًا', 'Go on to the next video automatically')} checked={s.autoNext} onChange={(v) => d.set({ autoNext: v })} />
          <ToggleRow label={tx('ابدأ بلا صوت', 'Start muted')} hint={tx('المتصفحات تمنع التشغيل التلقائي بالصوت؛ يشغّله العميل بضغطة.', 'Browsers block autoplay with sound; the shopper turns it on with a tap.')} checked={s.muted} onChange={(v) => d.set({ muted: v })} />
        </div>
      </Card>
    </>
  );

  const shown = videosFor({ ...s, home: true }, 'home', { sells: (p) => sells.has(p), hasFile });
  const preview = (
    <PreviewFrame page={tx('الرئيسية', 'Home')} note={tx('المعاينة تشغّل المشغّل الحقيقي؛ الإضافة فيها لا تغيّر الحقيبة.', 'The preview runs the real player; adding there doesn’t change the bag.')}>
      {shown.length ? (
        <>
          <ul className="flex gap-3 overflow-x-auto pb-2">
            {shown.map((v, k) => (
              <li key={v.id} className="shrink-0">
                <button type="button" onClick={() => setPlay(videos.findIndex((x) => x.id === v.id))} className="flex w-16 flex-col items-center gap-1 text-[11px] text-fg">
                  <span className="rounded-full bg-gradient-to-tr from-brand-600 via-fuchsia-500 to-amber-400 p-[2px]"><span className="block rounded-full bg-bg p-[2px]"><span className="relative block size-12 overflow-hidden rounded-full bg-neutral-800">{v.cover && <img src={v.cover} alt="" className="absolute inset-0 size-full object-cover" />}</span></span></span>
                  <span className="line-clamp-1 w-full text-center">{v.title || nameOf(v.products[0]) || tx(`فيديو ${k + 1}`, `Video ${k + 1}`)}</span>
                </button>
              </li>
            ))}
          </ul>
          <div className="mt-2 space-y-2" aria-hidden="true"><div className="h-24 rounded-md bg-surface-2" /><div className="h-3 w-2/3 rounded bg-surface-2" /></div>
          <Button size="sm" variant="secondary" className="mt-3 w-full" onClick={() => setPlay(videos.findIndex((x) => x.id === shown[0].id))}><Play className="size-4" aria-hidden="true" />{tx('شغّل كما يراه العميل', 'Play as the shopper sees it')}</Button>
        </>
      ) : <p className="py-10 text-center text-sm text-muted">{tx('ستظهر القصص هنا بعد رفع فيديو وإظهاره.', 'Stories show here once a video is uploaded and shown.')}</p>}
    </PreviewFrame>
  );

  const playList = videos.filter((v) => hasFile(v.id)).map((v) => ({ ...v, products: v.products.filter((p) => sells.has(p)) }));
  const playStart = play === null ? 0 : Math.max(0, playList.findIndex((v) => v.id === videos[play]?.id));

  return (
    <>
      <AppLayout results={results} settings={settings} preview={preview} />
      <AppSaveBar d={d} error={errs.length ? errText[errs[0]] : undefined} />
      {play !== null && playList.length > 0 && <StoryPlayer list={playList} start={playStart} s={s} preview onClose={() => setPlay(null)} />}
      {tagVideo && <TagModal v={tagVideo} onClose={() => setTagFor(null)} onSave={(ids) => { patch(tagVideo.id, { products: ids }); setTagFor(null); }} />}
      {coverVideo && clips.urls[coverVideo.id] && <CoverModal src={clips.urls[coverVideo.id]} duration={coverVideo.file.duration} onClose={() => setCoverFor(null)} onSave={(cover) => { patch(coverVideo.id, { cover }); setCoverFor(null); }} />}
      {delVideo && (
        <Modal title={tx('حذف الفيديو؟', 'Delete the video?')} onClose={() => setDelFor(null)}
          description={tx('يختفي من المتجر بعد الحفظ، ويُحذف ملفه من هذا المتصفح. نتائجه السابقة تبقى في المجموع.', 'It leaves the store once you save, and its file is removed from this browser. Its past results stay in the totals.')}
          footer={<><Button variant="secondary" onClick={() => setDelFor(null)}>{tx('إلغاء', 'Cancel')}</Button><Button className="bg-red-600 hover:bg-red-700" onClick={() => { setVideos(videos.filter((x) => x.id !== delVideo.id)); logAction('apps', { ar: 'حذف فيديو من «فيديوهات وقصص للتسوق» (بانتظار الحفظ)', en: 'Removed a video from “Shoppable videos” (pending save)' }, { target: 'videoshop' }); setDelFor(null); }}><Trash2 className="size-4" aria-hidden="true" />{tx('احذف', 'Delete')}</Button></>}>
          <p className="text-sm text-muted"><bdi>{delVideo.file.name}</bdi> · <bdi dir="ltr">{clock(delVideo.file.duration)}</bdi></p>
        </Modal>
      )}
    </>
  );
}

/** Tag up to 4 products (searchable list of the merchant's active products). */
function TagModal({ v, onClose, onSave }: { v: ShopVideo; onClose: () => void; onSave: (ids: string[]) => void }) {
  const tx = useTx();
  const [ids, setIds] = useState(v.products);
  const [err, setErr] = useState<string | null>(null);
  return (
    <Modal title={tx('المنتجات في الفيديو', 'Products in the video')} description={tx(`اختر حتى ${MAX_PRODUCTS} منتجات تظهر تحت الفيديو بزر «أضف للحقيبة». الترتيب كما تختار.`, `Pick up to ${MAX_PRODUCTS} products shown under the video with “Add to bag”, in the order you pick them.`)} onClose={onClose}
      footer={<><Button variant="secondary" onClick={onClose}>{tx('إلغاء', 'Cancel')}</Button><Button onClick={() => onSave(ids)}>{tx('تم', 'Done')}</Button></>}>
      <ProductPicker label={tx('المنتجات', 'Products')} value={ids} error={err} onChange={(next) => {
        if (next.length > MAX_PRODUCTS) { setErr(tx(`الحد ${MAX_PRODUCTS} منتجات. أزل واحدًا أولًا.`, `The limit is ${MAX_PRODUCTS}. Remove one first.`)); return; }
        setErr(null); setIds(next);
      }} />
    </Modal>
  );
}

/** Choose the cover: scrub the clip and capture the frame shown (drawn on a canvas as a small JPEG). */
function CoverModal({ src, duration, onClose, onSave }: { src: string; duration: number; onClose: () => void; onSave: (cover: string) => void }) {
  const tx = useTx();
  const ref = useRef<HTMLVideoElement>(null);
  const [t, setT] = useState(0);
  const [fail, setFail] = useState(false);
  return (
    <Modal title={tx('غلاف الفيديو', 'Video cover')} description={tx('حرّك المؤشر لاختيار اللقطة التي تظهر في دائرة القصة.', 'Move the slider to the frame shown in the story circle.')} onClose={onClose}
      footer={<><Button variant="secondary" onClick={onClose}>{tx('إلغاء', 'Cancel')}</Button><Button onClick={() => { const c = ref.current ? grab(ref.current) : ''; if (!c) { setFail(true); return; } onSave(c); }}><Camera className="size-4" aria-hidden="true" />{tx('استخدم هذه اللقطة', 'Use this frame')}</Button></>}>
      <video ref={ref} src={src} muted playsInline preload="auto" className="mx-auto max-h-[45vh] rounded-xl bg-black" onLoadedMetadata={(e) => { e.currentTarget.currentTime = Math.min(0.5, duration / 2); }} />
      <Field label={tx('اللقطة', 'Frame')} hint={<bdi dir="ltr">{clock(t)} / {clock(duration)}</bdi>}>{(p) => (
        <input {...p} type="range" min={0} max={Math.max(0.1, duration - 0.05)} step={0.05} value={t} className="w-full accent-brand-600"
          onChange={(e) => { const x = Number(e.target.value); setT(x); setFail(false); if (ref.current) ref.current.currentTime = x; }} />
      )}</Field>
      {fail && <p className="text-xs font-medium text-red-600 dark:text-red-400">{tx('تعذّر التقاط اللقطة. جرّب لقطة أخرى.', 'Couldn’t capture the frame. Try another one.')}</p>}
    </Modal>
  );
}
