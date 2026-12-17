import { useState, useEffect, useRef, useCallback } from "react";
import PageSEO from '@/components/PageSEO';
import { supabase } from "@/integrations/supabase/client";
import { privatePhotoUrl } from "@/lib/private-booking-photos";
import { useUserRole } from "@/hooks/use-user-role";
import { useAuth } from "@/contexts/AuthContext";
import { Navigate, useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Loader2, Search, ImageIcon, ChevronLeft, ChevronRight, LogOut, RotateCw, RotateCcw, Download } from "lucide-react";
import { nextTurn, type QuarterTurn } from "@/lib/agreement-photo-layout";
import { batchZipName, buildPhotoZip, downloadBlob, loadBatchTurns, saveBatchTurns, turnPhotoBlob, type ZipPhoto } from "@/lib/photo-batch-download";

type ZipState =
  | { status: "working"; done: number; total: number }
  | { status: "ready"; blob: Blob; name: string }
  | { status: "error"; message: string };

type PhotoItem = { url: string; thumbUrl?: string; name: string; folder: string };
type BatchGroup = {
  reservationNo: string;
  rego: string;
  batchId: string;
  batchLabel: string;
  sortKey: number;
  photos: PhotoItem[];
  isHydrated?: boolean;
};
type IndexedBatchRow = {
  reservation_no: string;
  rego: string;
  batch_id: string;
  batch_label: string;
  sort_key: number | string | null;
  photo_count?: number | null;
};

const BATCH_PAGE_SIZE = 5;

const normalizeSearchTerm = (value: string) => value.replace(/[^a-zA-Z0-9]/g, "").toUpperCase();

const formatBatchDate = (batchId: string): string => {
  const match = batchId.match(/batch-(\d+)/);
  if (!match) return batchId;
  const date = new Date(Number(match[1]));
  if (isNaN(date.getTime())) return batchId;
  return date.toLocaleString("en-NZ", {
    day: "2-digit", month: "2-digit", year: "numeric",
    hour: "2-digit", minute: "2-digit", hour12: true,
  });
};

const getBatchSortKey = (batchId: string): number => {
  const match = batchId.match(/batch-(\d+)/);
  return match ? Number(match[1]) : 0;
};

const PhotoGallery = () => {
  const { user, loading: authLoading, signOut } = useAuth();
  const navigate = useNavigate();
  const { isOfficeAdmin, isLoading: roleLoading } = useUserRole();

  const [searchTerm, setSearchTerm] = useState("");
  const [batches, setBatches] = useState<BatchGroup[]>([]);
  const [flatPhotos, setFlatPhotos] = useState<PhotoItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState(false);
  const [viewingIndex, setViewingIndex] = useState<number | null>(null);
  const [activeBatchPhotos, setActiveBatchPhotos] = useState<PhotoItem[]>([]);
  const [activeBatch, setActiveBatch] = useState<BatchGroup | null>(null);
  const [searchMode, setSearchMode] = useState<"reservation" | "rego" | "recent">("recent");

  // All discovered batches (for recent feed & infinite scroll)
  const [allBatches, setAllBatches] = useState<BatchGroup[]>([]);
  const [visibleCount, setVisibleCount] = useState(BATCH_PAGE_SIZE);
  const [initialLoading, setInitialLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [loadingMoreSearch, setLoadingMoreSearch] = useState(false);
  const [scanComplete, setScanComplete] = useState(false);
  const [activeSearchTerm, setActiveSearchTerm] = useState("");
  const [hasMoreSearchBatches, setHasMoreSearchBatches] = useState(false);
  const sentinelRef = useRef<HTMLDivElement>(null);

  const getPhotoUrls = async (path: string) => {
    const [url, thumb] = await Promise.all([privatePhotoUrl(path), privatePhotoUrl(path, true).catch(() => null)]);
    // Resized thumbnails need the storage image-resizing feature; fall back to the full photo if it's unavailable.
    const thumbUrl = thumb || url;
    return { url, thumbUrl };
  };

  const collectFiles = async (folder: string): Promise<PhotoItem[]> => {
    try {
      const results: PhotoItem[] = [];
      const { data: files, error } = await supabase.storage.from("vehicle-photos").list(folder, { limit: 200 });
      if (error || !files) {
        if (error) console.error("Failed to list files for folder:", folder, error);
        return results;
      }

      // Sign every photo in the batch at once instead of one after another.
      const signed = await Promise.all(files.filter(file => file.id).map(async file => {
        const path = `${folder}/${file.name}`;
        try { return { ...await getPhotoUrls(path), name: file.name, folder }; }
        catch (error) { console.error("Photo link failed:", path, error); return null; }
      }));
      for (const item of signed) if (item) results.push(item);

      return results;
    } catch (error) {
      console.error("Failed to collect files for folder:", folder, error);
      return [];
    }
  };

  const getBatchFolder = (batch: BatchGroup): string => {
    if (batch.batchId === "legacy-flat") return batch.reservationNo;
    if (batch.batchId === "legacy-rego") return `${batch.reservationNo}/${batch.rego}`;
    return `${batch.reservationNo}/${batch.rego}/${batch.batchId}`;
  };

  const getBatchKey = (batch: Pick<BatchGroup, "reservationNo" | "rego" | "batchId">) =>
    `${batch.reservationNo}::${batch.rego}::${batch.batchId}`;

  const mergeLoadedBatches = (existing: BatchGroup[], loaded: BatchGroup[]) => {
    const loadedMap = new Map(loaded.map((batch) => [getBatchKey(batch), batch]));
    return existing.map((batch) => loadedMap.get(getBatchKey(batch)) ?? batch);
  };

  const mapIndexedBatch = (row: IndexedBatchRow): BatchGroup => ({
    reservationNo: row.reservation_no,
    rego: row.rego,
    batchId: row.batch_id,
    batchLabel: row.batch_label,
    sortKey: Number(row.sort_key ?? 0),
    photos: [],
    isHydrated: false,
  });

  const fetchIndexedBatches = useCallback(async (rawTerm: string, offset = 0) => {
    const normalizedTerm = normalizeSearchTerm(rawTerm);
    if (!normalizedTerm) return { batches: [] as BatchGroup[], hasMore: false };

    const pattern = `%${normalizedTerm}%`;
    const { data, error } = await supabase
      .from("photo_batches")
      .select("reservation_no, rego, batch_id, batch_label, sort_key, photo_count")
      .or(`reservation_search.ilike.${pattern},rego_search.ilike.${pattern}`)
      .order("sort_key", { ascending: false })
      .range(offset, offset + BATCH_PAGE_SIZE);

    if (error) throw error;

    const rows = (data ?? []) as IndexedBatchRow[];
    return {
      batches: rows.slice(0, BATCH_PAGE_SIZE).map(mapIndexedBatch),
      hasMore: rows.length > BATCH_PAGE_SIZE,
    };
  }, []);

  // Scan all folders to discover batches on mount
  const runStorageScan = useCallback(async (): Promise<BatchGroup[]> => {
    const { data: topLevel } = await supabase.storage.from("vehicle-photos").list("", { limit: 1000 });
    if (!topLevel) return [];
    const perReservation = await Promise.all(
      topLevel
        .filter((r) => !r.id) // folders only
        .map(async (resFolder): Promise<BatchGroup[]> => {
          const { data: subItems } = await supabase.storage
            .from("vehicle-photos")
            .list(resFolder.name, { limit: 200 });
          if (!subItems) return [];

          const batches: BatchGroup[] = [];
          const hasDirectFiles = subItems.some((item) => item.id);

          if (hasDirectFiles) {
            const oldestFile = subItems
              .filter((f) => f.id)
              .sort(
                (a, b) =>
                  new Date(a.created_at || 0).getTime() -
                  new Date(b.created_at || 0).getTime()
              )[0];
            const sortKey = oldestFile?.created_at
              ? new Date(oldestFile.created_at).getTime()
              : 0;
            batches.push({
              reservationNo: resFolder.name,
              rego: "",
              batchId: "legacy-flat",
              batchLabel: "Earlier uploads",
              sortKey,
              photos: [],
              isHydrated: false,
            });
          }

          const regoResults = await Promise.all(
            subItems
              .filter((s) => !s.id)
              .map(async (sub): Promise<BatchGroup[]> => {
                const regoPath = `${resFolder.name}/${sub.name}`;
                const { data: regoItems } = await supabase.storage
                  .from("vehicle-photos")
                  .list(regoPath, { limit: 200 });
                if (!regoItems) return [];

                const out: BatchGroup[] = [];
                const regoHasFiles = regoItems.some((item) => item.id);

                if (regoHasFiles) {
                  const oldestFile = regoItems
                    .filter((f) => f.id)
                    .sort(
                      (a, b) =>
                        new Date(a.created_at || 0).getTime() -
                        new Date(b.created_at || 0).getTime()
                    )[0];
                  const sortKey = oldestFile?.created_at
                    ? new Date(oldestFile.created_at).getTime()
                    : 0;
                  out.push({
                    reservationNo: resFolder.name,
                    rego: sub.name,
                    batchId: "legacy-rego",
                    batchLabel: "Earlier uploads",
                    sortKey,
                    photos: [],
                    isHydrated: false,
                  });
                }

                for (const bf of regoItems) {
                  if (bf.id) continue;
                  if (!bf.name.startsWith("batch-")) continue;
                  out.push({
                    reservationNo: resFolder.name,
                    rego: sub.name,
                    batchId: bf.name,
                    batchLabel: formatBatchDate(bf.name),
                    sortKey: getBatchSortKey(bf.name),
                    photos: [],
                    isHydrated: false,
                  });
                }
                return out;
              })
          );
          return batches.concat(...regoResults);
        })
    );
    const discovered: BatchGroup[] = perReservation.flat();
    discovered.sort((a, b) => b.sortKey - a.sortKey);
    return discovered;
  }, []);

  const persistBatchIndex = useCallback(async (batches: BatchGroup[]) => {
    if (batches.length === 0) return;
    const rows = batches.map((b) => ({
      reservation_no: b.reservationNo,
      rego: b.rego,
      batch_id: b.batchId,
      batch_label: b.batchLabel,
      sort_key: b.sortKey,
    }));
    const CHUNK = 500;
    for (let i = 0; i < rows.length; i += CHUNK) {
      void supabase
        .from("photo_batches")
        .upsert(rows.slice(i, i + CHUNK), {
          onConflict: "reservation_no,rego,batch_id",
        });
    }
  }, []);

  const scanAllBatches = useCallback(async () => {
    setInitialLoading(true);
    try {
      // Fast path: read the pre-built index. If populated, we render
      // instantly, then run a background reconciliation scan so any
      // previously-uploaded batches that aren't in the index yet still get
      // picked up (and indexed for next time).
      const { data: indexed, error: indexErr } = await supabase
        .from("photo_batches")
        .select("reservation_no, rego, batch_id, batch_label, sort_key")
        .order("sort_key", { ascending: false })
        .limit(1000);
      if (!indexErr && indexed && indexed.length > 0) {
        const fromIndex: BatchGroup[] = indexed.map((r) => ({
          reservationNo: r.reservation_no,
          rego: r.rego,
          batchId: r.batch_id,
          batchLabel: r.batch_label,
          sortKey: Number(r.sort_key),
          photos: [],
          isHydrated: false,
        }));
        setAllBatches(fromIndex);
        setVisibleCount(BATCH_PAGE_SIZE);
        setScanComplete(true);
        setInitialLoading(false);

        // Background reconciliation: merge in any batches missing from the
        // index (older uploads made before this table existed).
        (async () => {
          try {
            const discovered = await runStorageScan();
            if (discovered.length === 0) return;
            const knownKeys = new Set(
              fromIndex.map((b) => getBatchKey(b))
            );
            const missing = discovered.filter(
              (b) => !knownKeys.has(getBatchKey(b))
            );
            if (missing.length === 0) return;
            setAllBatches((prev) => {
              const merged = [...prev, ...missing];
              merged.sort((a, b) => b.sortKey - a.sortKey);
              return merged;
            });
            void persistBatchIndex(missing);
          } catch (err) {
            console.warn("Background photo-batch reconcile failed:", err);
          }
        })();
        return;
      }

      const { data: topLevel } = await supabase.storage.from("vehicle-photos").list("", { limit: 1000 });
      if (!topLevel) { setInitialLoading(false); setScanComplete(true); return; }

      // Process every reservation folder in parallel (was sequential → primary
      // cause of slow load: hundreds of round-trips fired one at a time).
      const perReservation = await Promise.all(
        topLevel
          .filter((r) => !r.id) // folders only
          .map(async (resFolder): Promise<BatchGroup[]> => {
            const { data: subItems } = await supabase.storage
              .from("vehicle-photos")
              .list(resFolder.name, { limit: 200 });
            if (!subItems) return [];

            const batches: BatchGroup[] = [];
            const hasDirectFiles = subItems.some((item) => item.id);

            if (hasDirectFiles) {
              const oldestFile = subItems
                .filter((f) => f.id)
                .sort(
                  (a, b) =>
                    new Date(a.created_at || 0).getTime() -
                    new Date(b.created_at || 0).getTime()
                )[0];
              const sortKey = oldestFile?.created_at
                ? new Date(oldestFile.created_at).getTime()
                : 0;
              batches.push({
                reservationNo: resFolder.name,
                rego: "",
                batchId: "legacy-flat",
                batchLabel: "Earlier uploads",
                sortKey,
                photos: [],
                isHydrated: false,
              });
            }

            // Parallelize the rego-folder walk within this reservation
            const regoResults = await Promise.all(
              subItems
                .filter((s) => !s.id)
                .map(async (sub): Promise<BatchGroup[]> => {
                  const regoPath = `${resFolder.name}/${sub.name}`;
                  const { data: regoItems } = await supabase.storage
                    .from("vehicle-photos")
                    .list(regoPath, { limit: 200 });
                  if (!regoItems) return [];

                  const out: BatchGroup[] = [];
                  const regoHasFiles = regoItems.some((item) => item.id);

                  if (regoHasFiles) {
                    const oldestFile = regoItems
                      .filter((f) => f.id)
                      .sort(
                        (a, b) =>
                          new Date(a.created_at || 0).getTime() -
                          new Date(b.created_at || 0).getTime()
                      )[0];
                    const sortKey = oldestFile?.created_at
                      ? new Date(oldestFile.created_at).getTime()
                      : 0;
                    out.push({
                      reservationNo: resFolder.name,
                      rego: sub.name,
                      batchId: "legacy-rego",
                      batchLabel: "Earlier uploads",
                      sortKey,
                      photos: [],
                      isHydrated: false,
                    });
                  }

                  for (const bf of regoItems) {
                    if (bf.id) continue;
                    if (!bf.name.startsWith("batch-")) continue;
                    out.push({
                      reservationNo: resFolder.name,
                      rego: sub.name,
                      batchId: bf.name,
                      batchLabel: formatBatchDate(bf.name),
                      sortKey: getBatchSortKey(bf.name),
                      photos: [],
                      isHydrated: false,
                    });
                  }
                  return out;
                })
            );
            return batches.concat(...regoResults);
          })
      );
      const discovered: BatchGroup[] = perReservation.flat();
      discovered.sort((a, b) => b.sortKey - a.sortKey);
      setAllBatches(discovered);
      setVisibleCount(BATCH_PAGE_SIZE);
      setScanComplete(true);
      void persistBatchIndex(discovered);
    } catch (err) {
      console.error("Scan error:", err);
    } finally {
      setInitialLoading(false);
    }
  }, [runStorageScan, persistBatchIndex]);

  // No auto-load: the gallery stays empty until the user searches by
  // reservation number or rego. This avoids the up-front bucket scan.

  const loadMoreSearchBatches = useCallback(async () => {
    if (!activeSearchTerm || loadingMoreSearch || !hasMoreSearchBatches) return;

    setLoadingMoreSearch(true);
    try {
      const nextPage = await fetchIndexedBatches(activeSearchTerm, allBatches.length);
      setAllBatches((prev) => [...prev, ...nextPage.batches]);
      setVisibleCount((prev) => prev + nextPage.batches.length);
      setHasMoreSearchBatches(nextPage.hasMore);
    } catch (err) {
      console.error("Failed to load more photo batches:", err);
      setHasMoreSearchBatches(false);
    } finally {
      setLoadingMoreSearch(false);
    }
  }, [activeSearchTerm, allBatches.length, fetchIndexedBatches, hasMoreSearchBatches, loadingMoreSearch]);

  // Infinite scroll observer
  useEffect(() => {
    if (searchMode !== "recent") return;
    const sentinel = sentinelRef.current;
    if (!sentinel) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries[0].isIntersecting || initialLoading || loadingMore || loadingMoreSearch) return;

        if (searched && hasMoreSearchBatches) {
          void loadMoreSearchBatches();
          return;
        }

        if (visibleCount < allBatches.length) {
          setLoadingMore(true);
          setVisibleCount(prev => Math.min(prev + BATCH_PAGE_SIZE, allBatches.length));
        }
      },
      { rootMargin: "300px 0px", threshold: 0 }
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [searchMode, searched, visibleCount, allBatches.length, initialLoading, loadingMore, loadingMoreSearch, hasMoreSearchBatches, loadMoreSearchBatches]);

  // Load photos for newly visible batches
  useEffect(() => {
    if (searchMode !== "recent" || initialLoading) return;

    let cancelled = false;

    const loadNewBatches = async () => {
      const toLoad = allBatches.slice(0, visibleCount).filter((batch) => !batch.isHydrated);
      if (toLoad.length === 0) {
        setLoadingMore(false);
        return;
      }

      const results = await Promise.allSettled(
        toLoad.map(async (batch) => ({
          ...batch,
          photos: await collectFiles(getBatchFolder(batch)),
          isHydrated: true,
        }))
      );

      if (cancelled) return;

      const loaded = results.flatMap((result) => {
        if (result.status === "fulfilled") return [result.value];
        console.error("Failed to load batch photos:", result.reason);
        return [];
      });

      if (loaded.length > 0) {
        setAllBatches((prev) => mergeLoadedBatches(prev, loaded));
      }

      setLoadingMore(false);
    };

    loadNewBatches();

    return () => {
      cancelled = true;
    };
  }, [allBatches, visibleCount, searchMode, initialLoading]);

  const normalize = normalizeSearchTerm;

  const searchPhotos = async () => {
    const rawTerm = searchTerm.trim();
    const term = normalizeSearchTerm(rawTerm);
    if (!term) {
      handleClearSearch();
      return;
    }

    setLoading(true);
    setSearched(true);
    setBatches([]);
    setFlatPhotos([]);
    setAllBatches([]);
    setVisibleCount(BATCH_PAGE_SIZE);
    setScanComplete(false);
    setActiveSearchTerm("");
    setHasMoreSearchBatches(false);

    // Fast path: use the pre-built photo_batches index. Fetch only the first
    // 5 batch records, then load the next 5 on scroll instead of scanning the
    // whole storage bucket.
    try {
      const firstPage = await fetchIndexedBatches(rawTerm, 0);
      if (firstPage.batches.length > 0) {
        setAllBatches(firstPage.batches);
        setActiveSearchTerm(rawTerm);
        setHasMoreSearchBatches(firstPage.hasMore);
        setSearchMode("recent"); // reuse the batch-feed rendering + infinite scroll
        setVisibleCount(firstPage.batches.length);
        setScanComplete(true);
        setLoading(false);
        return;
      }
    } catch (err) {
      console.warn("Photo index lookup failed:", err);
    }

    setSearchMode("recent");
    setScanComplete(true);
    setLoading(false);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter") searchPhotos();
  };

  const handleClearSearch = () => {
    setSearchTerm("");
    setSearchMode("recent");
    setVisibleCount(BATCH_PAGE_SIZE);
    setSearched(false);
    setBatches([]);
    setFlatPhotos([]);
    setAllBatches([]);
    setActiveSearchTerm("");
    setHasMoreSearchBatches(false);
  };

  // Determine which batches to show
  const displayBatches = searchMode === "rego" ? batches : searchMode === "recent" ? allBatches.slice(0, visibleCount) : [];
  const hasResults = searchMode === "reservation" ? flatPhotos.length > 0 : displayBatches.length > 0;

  // Photo turns are remembered per batch (by photo file name) on this computer.
  const [batchTurns, setBatchTurns] = useState<Record<string, Record<string, QuarterTurn>>>({});
  // Track the last rotation applied so new photos inherit it
  const [currentRotation, setCurrentRotation] = useState<QuarterTurn>(0);
  const [zipStates, setZipStates] = useState<Record<string, ZipState>>({});

  const turnsKeyFor = (batch: BatchGroup | null) => (batch ? getBatchKey(batch) : "flat");
  const turnsFor = (batch: BatchGroup | null): Record<string, QuarterTurn> =>
    batchTurns[turnsKeyFor(batch)] ?? (batch ? loadBatchTurns(batch) : {});

  const updateTurns = (batch: BatchGroup | null, change: (turns: Record<string, QuarterTurn>) => Record<string, QuarterTurn>) => {
    const key = turnsKeyFor(batch);
    setBatchTurns((prev) => {
      const next = change(prev[key] ?? (batch ? loadBatchTurns(batch) : {}));
      if (batch) saveBatchTurns(batch, next);
      return { ...prev, [key]: next };
    });
    // A prepared zip no longer matches the photos once one is turned.
    setZipStates((prev) => {
      if (!(key in prev) || prev[key].status === "working") return prev;
      const { [key]: _dropped, ...rest } = prev;
      return rest;
    });
  };

  const turnBatch = (batch: BatchGroup, dir: 1 | -1) =>
    updateTurns(batch, (turns) => {
      const next = { ...turns };
      batch.photos.forEach((photo) => { next[photo.name] = nextTurn(turns[photo.name], dir); });
      return next;
    });

  const navigatePhoto = (direction: number) => {
    if (viewingIndex === null) return;
    const next = viewingIndex + direction;
    if (next >= 0 && next < activeBatchPhotos.length) {
      const nextName = activeBatchPhotos[next].name;
      const turns = turnsFor(activeBatch);
      // If the next photo hasn't been explicitly rotated, apply the current rotation
      if (!(nextName in turns)) {
        updateTurns(activeBatch, (prev) => ({ ...prev, [nextName]: currentRotation }));
      } else {
        setCurrentRotation(turns[nextName]);
      }
      setViewingIndex(next);
    }
  };

  const rotateCurrentPhoto = () => {
    if (viewingIndex === null || !activeBatchPhotos[viewingIndex]) return;
    const name = activeBatchPhotos[viewingIndex].name;
    const newRotation = nextTurn(turnsFor(activeBatch)[name], 1);
    updateTurns(activeBatch, (prev) => ({ ...prev, [name]: newRotation }));
    setCurrentRotation(newRotation);
  };

  const openLightbox = (photo: PhotoItem, batchPhotos: PhotoItem[], batch: BatchGroup | null = null) => {
    setActiveBatchPhotos(batchPhotos);
    setActiveBatch(batch);
    const idx = batchPhotos.findIndex(p => p.url === photo.url);
    setViewingIndex(idx >= 0 ? idx : 0);
  };

  const fetchPhotoBlob = async (photo: PhotoItem): Promise<Blob> => {
    let response = await fetch(photo.url, { mode: "cors" }).catch(() => null);
    if (!response?.ok) {
      // The private link shown on the page may have expired; ask for a fresh one.
      response = await fetch(await privatePhotoUrl(`${photo.folder}/${photo.name}`), { mode: "cors" });
    }
    if (!response.ok) throw new Error(`Photo ${photo.name} could not be downloaded`);
    return response.blob();
  };

  const downloadBatch = async (batch: BatchGroup) => {
    const key = getBatchKey(batch);
    const current = zipStates[key];
    if (current?.status === "working") return;
    if (current?.status === "ready") { downloadBlob(current.blob, current.name); return; }

    const photos = batch.photos;
    const turns = turnsFor(batch);
    const files: ZipPhoto[] = new Array(photos.length);
    let done = 0;
    setZipStates((prev) => ({ ...prev, [key]: { status: "working", done: 0, total: photos.length } }));
    try {
      let cursor = 0;
      const worker = async () => {
        while (cursor < photos.length) {
          const index = cursor++;
          const photo = photos[index];
          const turn = turns[photo.name] || 0;
          const blob = await turnPhotoBlob(await fetchPhotoBlob(photo), turn);
          files[index] = { name: photo.name, blob, turned: turn !== 0 };
          done += 1;
          setZipStates((prev) => ({ ...prev, [key]: { status: "working", done, total: photos.length } }));
        }
      };
      await Promise.all(Array.from({ length: Math.min(6, photos.length) }, worker));
      const blob = await buildPhotoZip(files);
      const name = batchZipName(batch);
      setZipStates((prev) => ({ ...prev, [key]: { status: "ready", blob, name } }));
      downloadBlob(blob, name);
    } catch (error) {
      console.error("Photo zip failed:", error);
      setZipStates((prev) => ({ ...prev, [key]: { status: "error", message: "The zip could not be made because a photo failed to download. Please try again." } }));
    }
  };

  const totalCount = searchMode === "reservation" ? flatPhotos.length : displayBatches.reduce((s, b) => s + b.photos.length, 0);


  if (authLoading || roleLoading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!user) return <Navigate to="/login" replace />;
  if (!isOfficeAdmin) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <p className="text-lg text-muted-foreground">You do not have permission to access this page.</p>
      </div>
    );
  }

  return (
    <>
      <PageSEO
        title="Photo Gallery | James Blond"
        description="Vehicle photo gallery for James Blond Rentals fleet."
        noindex
      />

      <div className="container mx-auto px-4 py-8 max-w-6xl">
        <div className="flex items-center justify-between mb-6">
          <h1 className="text-2xl font-bold">Vehicle Photo Gallery</h1>
          <Button
            variant="outline"
            size="sm"
            onClick={async () => { await signOut(); navigate("/login"); }}
          >
            <LogOut className="h-4 w-4 mr-1" />
            Logout
          </Button>
        </div>

        <div className="flex gap-2 mb-6">
          <Input
            placeholder="Search by reservation no or rego..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value.toUpperCase())}
            onKeyDown={handleKeyDown}
            className="max-w-md uppercase"
          />
          <Button onClick={searchPhotos} disabled={loading || !searchTerm.trim()}>
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4 mr-1" />}
            Search
          </Button>
          {searched && (
            <Button variant="ghost" size="sm" onClick={handleClearSearch}>
              Clear
            </Button>
          )}
        </div>

        {(loading || initialLoading) && (
          <div className="flex items-center justify-center py-20">
            <Loader2 className="h-8 w-8 animate-spin text-primary" />
            <span className="ml-2 text-muted-foreground">
              {initialLoading ? "Loading recent uploads..." : "Searching..."}
            </span>
          </div>
        )}

        {!loading && searched && !hasResults && (
          <div className="text-center py-20 text-muted-foreground">
            <ImageIcon className="h-12 w-12 mx-auto mb-3 opacity-50" />
            <p>No photos found for "{searchTerm}"</p>
          </div>
        )}

        {/* Reservation search — flat grid */}
        {!loading && searchMode === "reservation" && flatPhotos.length > 0 && (
          <>
            <p className="text-sm text-muted-foreground mb-4">{flatPhotos.length} photo(s) found</p>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3">
              {flatPhotos.map((photo, i) => (
                <div
                  key={i}
                  className="relative aspect-square rounded-lg overflow-hidden cursor-pointer border border-border hover:ring-2 hover:ring-primary transition-all"
                  onClick={() => openLightbox(photo, flatPhotos)}
                >
                  <img src={photo.thumbUrl ?? photo.url} alt={photo.name} className="w-full h-full object-cover" loading="lazy" decoding="async" />
                </div>
              ))}
            </div>
          </>
        )}

        {/* Batch view (recent feed or rego search) */}
        {!loading && !initialLoading && (searchMode === "rego" || searchMode === "recent") && displayBatches.length > 0 && (
          <>
            <p className="text-sm text-muted-foreground mb-4">
                {allBatches.length}{hasMoreSearchBatches ? "+" : ""} batch(es) found — showing {Math.min(visibleCount, allBatches.length)}
            </p>
            <div className="space-y-6">
              {displayBatches.map((batch) => {
                const turns = turnsFor(batch);
                const zipState = zipStates[getBatchKey(batch)];
                return (
                <Card key={`${batch.reservationNo}-${batch.rego}-${batch.batchId}`}>
                  <CardHeader className="pb-3">
                    <CardTitle className="text-base flex flex-wrap items-center gap-x-4 gap-y-1">
                      <span>Reservation: <span className="font-bold">{batch.reservationNo}</span></span>
                      <span className="text-muted-foreground">|</span>
                      <span>Rego: <span className="font-bold">{batch.rego}</span></span>
                      <span className="text-muted-foreground">|</span>
                      <span className="text-sm text-muted-foreground">{batch.batchLabel}</span>
                      <span className="ml-auto text-sm text-muted-foreground">{batch.photos.length} photo(s)</span>
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    {batch.photos.length === 0 ? (
                      batch.isHydrated ? (
                        <div className="py-4 text-sm text-muted-foreground text-center">
                          No photos available in this batch.
                        </div>
                      ) : (
                        <div className="flex items-center justify-center py-4">
                          <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
                          <span className="ml-2 text-sm text-muted-foreground">Loading photos...</span>
                        </div>
                      )
                    ) : (
                      <>
                        <div className="flex flex-wrap items-center gap-2 mb-3">
                          <Button variant="outline" size="sm" onClick={() => turnBatch(batch, -1)}>
                            <RotateCcw className="h-4 w-4 mr-1" />
                            Turn all left
                          </Button>
                          <Button variant="outline" size="sm" onClick={() => turnBatch(batch, 1)}>
                            <RotateCw className="h-4 w-4 mr-1" />
                            Turn all right
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            className="sm:ml-auto"
                            disabled={zipState?.status === "working"}
                            onClick={() => downloadBatch(batch)}
                          >
                            {zipState?.status === "working"
                              ? <Loader2 className="h-4 w-4 mr-1 animate-spin" />
                              : <Download className="h-4 w-4 mr-1" />}
                            {zipState?.status === "working"
                              ? `Preparing ${zipState.done} of ${zipState.total}…`
                              : zipState?.status === "ready"
                                ? "Save zip again"
                                : "Download all (zip)"}
                          </Button>
                        </div>
                        {zipState?.status === "error" && (
                          <p role="alert" className="mb-3 text-sm text-destructive">{zipState.message}</p>
                        )}
                        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3">
                          {batch.photos.map((photo, pi) => (
                            <div
                              key={pi}
                              className="relative aspect-square rounded-lg overflow-hidden cursor-pointer border border-border hover:ring-2 hover:ring-primary transition-all"
                              onClick={() => openLightbox(photo, batch.photos, batch)}
                            >
                              <img
                                src={photo.thumbUrl ?? photo.url}
                                alt={photo.name}
                                className="w-full h-full object-cover"
                                style={{ imageOrientation: "from-image", transform: `rotate(${turns[photo.name] || 0}deg)` }}
                                loading="lazy"
                                decoding="async"
                              />
                            </div>
                          ))}
                        </div>
                      </>
                    )}
                  </CardContent>
                </Card>
                );
              })}
            </div>

            {/* Infinite scroll sentinel */}
            {searchMode === "recent" && (visibleCount < allBatches.length || hasMoreSearchBatches) && (
              <div ref={sentinelRef} className="flex items-center justify-center py-8">
                {loadingMore || loadingMoreSearch ? (
                  <>
                    <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
                    <span className="ml-2 text-sm text-muted-foreground">Loading more...</span>
                  </>
                ) : (
                  <span className="text-sm text-muted-foreground">Scroll to load more batches</span>
                )}
              </div>
            )}
          </>
        )}

        {!loading && !searched && (
          <div className="text-center py-20 text-muted-foreground">
            <Search className="h-12 w-12 mx-auto mb-3 opacity-50" />
            <p className="text-base">Enter a reservation number or rego to view photos.</p>
            <p className="text-sm mt-2">Nothing loads until you search — results appear 5 batches at a time.</p>
          </div>
        )}

        {/* Lightbox */}
        <Dialog open={viewingIndex !== null} onOpenChange={() => { setViewingIndex(null); setActiveBatchPhotos([]); setActiveBatch(null); }}>
          <DialogContent className="max-w-[95vw] max-h-[95vh] p-2 bg-black/95 border-none">
            {viewingIndex !== null && activeBatchPhotos[viewingIndex] && (() => {
              const currentPhoto = activeBatchPhotos[viewingIndex];
              const rotation = turnsFor(activeBatch)[currentPhoto.name] || 0;
              return (
                <div className="relative flex items-center justify-center">
                  {viewingIndex > 0 && (
                    <button
                      onClick={() => navigatePhoto(-1)}
                      className="absolute left-2 z-10 p-2 rounded-full bg-white/20 hover:bg-white/40 text-white"
                    >
                      <ChevronLeft className="h-6 w-6" />
                    </button>
                  )}
                  <img
                    src={currentPhoto.url}
                    alt={currentPhoto.name}
                    className="w-full h-full object-contain max-h-[85vh] transition-transform duration-300"
                    style={{ transform: `rotate(${rotation}deg)` }}
                  />
                  {viewingIndex < activeBatchPhotos.length - 1 && (
                    <button
                      onClick={() => navigatePhoto(1)}
                      className="absolute right-2 z-10 p-2 rounded-full bg-white/20 hover:bg-white/40 text-white"
                    >
                      <ChevronRight className="h-6 w-6" />
                    </button>
                  )}
                  <button
                    onClick={rotateCurrentPhoto}
                    className="absolute top-2 right-2 z-10 p-2 rounded-full bg-white/20 hover:bg-white/40 text-white"
                    title="Rotate photo"
                  >
                    <RotateCw className="h-5 w-5" />
                  </button>
                  <p className="absolute bottom-2 left-1/2 -translate-x-1/2 text-white/70 text-xs">
                    {viewingIndex + 1} / {activeBatchPhotos.length} — {currentPhoto.folder}
                  </p>
                </div>
              );
            })()}
          </DialogContent>
        </Dialog>
      </div>
    </>
  );
};

export default PhotoGallery;
