'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Network from '@/lib/Netwrok';
import Endpoints from '@/constant/endpoints';
import instId from '@/constant/instId';

const stripHtml = (value) =>
  (typeof value === 'string' ? value.replace(/<[^>]*>/g, '') : value || '').trim();

const getCleanTitle = (item) => stripHtml(item?.title || item?.name) || 'Result';

const getItemTitle = (item) => item?.title || item?.name || 'Result';

const getMediaUrl = (item) => {
  const raw = item?.thumb || item?.image || item?.url || item?.banner;
  if (!raw) return null;
  return raw.startsWith('http') ? raw : `${Endpoints?.mediaBaseUrl || ''}${raw}`;
};

const sanitizeHtml = (html) => {
  if (typeof html !== 'string') return html || '';
  let out = html
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<title[\s\S]*?<\/title>/gi, '')
    .replace(/<link[^>]*>/gi, '')
    .replace(/<meta[^>]*>/gi, '')
    .replace(/<base[^>]*>/gi, '');
  const firstTag = out.indexOf('<');
  if (firstTag > 0) out = out.slice(firstTag);
  return out.trim();
};

const LEVEL1_ORDER = ['IIT-JEE', 'NEET-UG', 'FOUNDATION & BOARDS', 'FOUNDATION'];

const sortLevel1 = (list) => {
  const order = LEVEL1_ORDER.map((k) => k.toLowerCase());
  const getRank = (item) => {
    const t = getItemTitle(item).trim().toLowerCase();
    const exact = order.indexOf(t);
    if (exact !== -1) return exact;
    const partial = order.findIndex((k) => t.includes(k));
    return partial !== -1 ? partial : LEVEL1_ORDER.length;
  };
  return [...list].sort((a, b) => getRank(a) - getRank(b));
};

const isImageItem = (item) => {
  if (item?.entityType === 'folder') return false;
  return item?.entityType === 'image' || !!getMediaUrl(item);
};

const ResultPage = () => {
  const [course, setCourse] = useState(null);
  const [resultCourseId, setResultCourseId] = useState(null);
  const [groups, setGroups] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [lightboxIndex, setLightboxIndex] = useState(null);

  const getInstituteDetail = async () => {
    try {
      const response = await Network.fetchInstituteDetail(instId.instId);
      if (response?.instituteTechSetting?.mediaUrl) {
        Endpoints.mediaBaseUrl = response.instituteTechSetting.mediaUrl;
      }
    } catch (err) {
      console.log(err);
    }
  };

  useEffect(() => {
    window.scrollTo(0, 0);
    getInstituteDetail();
  }, []);

  // Load courses and keep only the "WEBSITE RESULTS" course
  const loadCourses = async () => {
    try {
      setLoading(true);
      setError('');
      const response = await Network.fetchCourses(instId.instId);
      const courses = response?.courses || [];
      const target = courses.find(
        (c) => (c?.name || c?.title || '').trim().toLowerCase() === 'website results'
      );

      if (!target?.id) {
        setCourse([]);
        return;
      }

      setResultCourseId(target.id);

      const content = await Network.fetchScheduleApi(target.id, 0);
      const folders = (content?.contentList || []).filter((item) => item?.active !== false);

      const withYears = await Promise.all(
        folders.map(async (folder) => {
          const childResponse = await Network.fetchScheduleApi(target.id, folder.id);
          const children = (childResponse?.contentList || [])
            .filter((it) => it?.active !== false)
            .sort((a, b) => {
              const na = parseFloat(String(a?.title || '').replace(/[^0-9.]/g, ''));
              const nb = parseFloat(String(b?.title || '').replace(/[^0-9.]/g, ''));
              return (Number.isFinite(nb) ? nb : 0) - (Number.isFinite(na) ? na : 0);
            });
          return {
            ...folder,
            children,
          };
        })
      );

      setCourse(withYears);
    } catch (err) {
      console.error('Error fetching courses:', err);
      setError('Failed to load courses.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadCourses();
  }, []);

  // Recursively fetch every folder of the course and merge all images into one list.
  const collectAllImages = useCallback(async (courseId, parentId, depth = 0) => {
    if (!courseId || depth > 6) return [];

    const response = await Network.fetchScheduleApi(courseId, parentId);
    let list = (response?.contentList || []).filter(
      (item) =>
        item?.active !== false &&
        getCleanTitle(item).toLowerCase() !== 'student testimonials'
    );

    // Keep the standard section order for the top-level folders.
    if (depth === 0) list = sortLevel1(list);

    const collected = [];
    const folderIds = [];
    for (const item of list) {
      if (isImageItem(item)) {
        collected.push(item);
      } else if (item?.id != null) {
        folderIds.push(item.id);
      }
    }

    const childResults = await Promise.all(
      folderIds.map((id) => collectAllImages(courseId, id, depth + 1))
    );

    return [...collected, ...childResults.flat()];
  }, []);

  useEffect(() => {
    if (!resultCourseId || !course || course.length === 0) return;
    let cancelled = false;

    const run = async () => {
      try {
        setLoading(true);
        setError('');

        const seen = new Set();
        let offset = 0;
        const built = [];

        for (const folder of course) {
          const all = await collectAllImages(resultCourseId, folder.id);
          if (cancelled) return;

          // Deduplicate by id (or media url) while preserving order.
          const unique = all.filter((img) => {
            const key = img?.id != null ? img.id : getMediaUrl(img);
            if (!key || seen.has(key)) return false;
            seen.add(key);
            return true;
          });

          built.push({
            id: folder?.id,
            name: getCleanTitle(folder),
            images: unique,
            startIndex: offset,
          });
          offset += unique.length;
        }

        setGroups(built);
      } catch (err) {
        console.error('Error fetching schedule:', err);
        if (!cancelled) setError('Failed to load results.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    run();
    return () => {
      cancelled = true;
    };
  }, [resultCourseId, course, collectAllImages]);

  const flatImages = groups.reduce((acc, group) => acc.concat(group.images || []), []);

  const openLightbox = (index) => setLightboxIndex(index);
  const closeLightbox = () => setLightboxIndex(null);
  const goPrev = () =>
    setLightboxIndex((prev) =>
      prev === null ? prev : (prev - 1 + flatImages.length) % flatImages.length
    );
  const goNext = () =>
    setLightboxIndex((prev) =>
      prev === null ? prev : (prev + 1) % flatImages.length
    );

  useEffect(() => {
    if (lightboxIndex === null) return;
    const handler = (e) => {
      if (e.key === 'Escape') closeLightbox();
      if (e.key === 'ArrowLeft') goPrev();
      if (e.key === 'ArrowRight') goNext();
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lightboxIndex, flatImages.length]);

  return (
    <section className="bg-slate-100/70 px-4 py-12 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-[85rem]">
        {/* Page header */}
        <div className="mb-8 text-center">
          {/* <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100/80 px-3 py-1 text-[11px] font-black uppercase tracking-widest text-emerald-800">
            <span className="h-2 w-2 rounded-full bg-emerald-600 animate-ping"></span>
            Website Results
          </span> */}
          <h1 className="mt-3 text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl lg:text-4xl">
            Real Students. Published Outcomes.
          </h1>
          <p className="mx-auto mt-3 max-w-2xl text-sm font-medium text-slate-600 sm:text-base">
            Every result published below comes from our students who qualified IIT-JEE, NEET,
            and Foundation &amp; Boards examinations.
          </p>
        </div>

        {/* Loading state */}
        {loading && (
          <div className="flex flex-col items-center justify-center gap-4 py-16">
            <div className="h-10 w-10 animate-spin rounded-full border-4 border-emerald-200 border-t-aurous-darkGreen"></div>
            <span className="text-sm font-semibold text-slate-500">Loading results…</span>
          </div>
        )}

        {/* Error state */}
        {!loading && error && (
          <div className="flex justify-center py-16 text-sm font-semibold text-rose-500">{error}</div>
        )}

        {/* Course not found */}
        {!loading && !error && course !== null && course.length === 0 && (
          <div className="flex justify-center py-16 text-sm font-semibold text-slate-500">
            No “WEBSITE RESULTS” course found.
          </div>
        )}

        {/* Empty state */}
        {!loading && !error && course && course.length > 0 && flatImages.length === 0 && (
          <div className="flex justify-center py-16 text-sm font-semibold text-slate-500">
            No result images available yet.
          </div>
        )}

        {/* Grouped gallery: folder name heading above its full images */}
        {flatImages.length > 0 && groups.map((group) => (
          <div key={group.id ?? group.name} className="mb-12 last:mb-0">
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/80 pb-3">
              <h2 className="text-xl font-extrabold tracking-tight text-slate-900 sm:text-2xl">
                {group.name}
              </h2>
              {/* <span className="rounded-full bg-emerald-100/80 px-3 py-1 text-xs font-bold text-emerald-800">
                {group.images.length} {group.images.length === 1 ? 'Result' : 'Results'}
              </span> */}
            </div>

            {group.images.length > 0 ? (
              <div className="grid grid-cols-12 gap-4">
                {group.images.map((item, i) => {
                  const mediaUrl = getMediaUrl(item);
                  const altText = getCleanTitle(item);
                  return (
                    <button
                      key={item?.id != null ? item.id : `${mediaUrl}-${i}`}
                      type="button"
                      onClick={() => openLightbox(group.startIndex + i)}
                      className="group col-span-12 block"
                    >
                      <div className="flex w-full justify-center">
                        {mediaUrl ? (
                          <img
                            src={mediaUrl}
                            alt={altText}
                            loading="lazy"
                            style={{ width: '90%', maxWidth: '1000px' }}
                            className="h-auto object-contain transition-transform duration-500 group-hover:scale-[1.02]"
                          />
                        ) : (
                          <div className="flex h-40 w-full items-center justify-center text-4xl text-emerald-200">
                            ★
                          </div>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="rounded-xl border border-dashed border-slate-300 bg-white/50 py-10 text-center text-sm font-semibold text-slate-400">
                No images in this folder yet.
              </div>
            )}
          </div>
        ))}

        {/* Footnote */}
        <div className="mt-10 flex flex-col items-center justify-between gap-2 border-t border-slate-200/60 pt-6 text-xs text-slate-500 sm:flex-row">
          <div className="flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse"></span>
            <span className="font-semibold text-slate-700">100% Authentic Classroom Ranks</span>
          </div>
          <p className="text-center text-[12px] font-semibold text-slate-600 sm:text-right">
            Premier Coaching Institute in Bhopal, Madhya Pradesh offering interactive Face-to-Face Classroom Learning.
          </p>
        </div>
      </div>

      {/* Lightbox */}
      {lightboxIndex !== null && flatImages[lightboxIndex] && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/90 p-4 sm:p-8"
          onClick={closeLightbox}
        >
          <button
            type="button"
            onClick={closeLightbox}
            aria-label="Close"
            className="absolute right-4 top-4 flex h-10 w-10 items-center justify-center rounded-full bg-white/10 text-2xl text-white transition hover:bg-white/20"
          >
            ×
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              goPrev();
            }}
            aria-label="Previous"
            className="absolute left-3 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full bg-white/10 text-xl text-white transition hover:bg-white/20 sm:left-6"
          >
            ‹
          </button>

          <div
            className="max-h-full max-w-5xl"
            onClick={(e) => e.stopPropagation()}
          >
            <img
              src={getMediaUrl(flatImages[lightboxIndex])}
              alt={getCleanTitle(flatImages[lightboxIndex])}
              className="max-h-[82vh] w-auto max-w-full rounded-lg object-contain shadow-2xl"
            />
            {/* <p className="mt-3 text-center text-sm font-semibold text-white/90">
              {sanitizeHtml(flatImages[lightboxIndex]?.title || flatImages[lightboxIndex]?.name) ||
                'Result Image'}
            </p> */}
          </div>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              goNext();
            }}
            aria-label="Next"
            className="absolute right-3 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full bg-white/10 text-xl text-white transition hover:bg-white/20 sm:right-6"
          >
            ›
          </button>
        </div>
      )}
    </section>
  );
};

export default ResultPage;
