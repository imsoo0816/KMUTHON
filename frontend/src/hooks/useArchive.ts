import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';
import { api } from '../api';
import { queryKeys } from '../api/queryKeys';
import { groupPhotosByDate } from '../lib/collections';
import { buildFullTextBlocks, getMaterialAvailability } from '../lib/export';
import type { AnalysisCounts, WeekDetail } from '../types/api';

/** 분석·요약이 진행 중일 때만 짧게 재조회 (§7.4). 완료되거나 화면을 떠나면 중단 */
export const POLL_INTERVAL_MS = 2500;

const hasInProgress = (c: AnalysisCounts | undefined) => !!c && c.pending + c.processing > 0;

/** 아카이브 07: 과목별 폴더 */
export function useArchive(semesterId: string | undefined) {
  return useQuery({
    queryKey: queryKeys.archive(semesterId ?? ''),
    queryFn: () => api.getArchive(semesterId!),
    enabled: !!semesterId,
    refetchInterval: (q) =>
      q.state.data?.courses.some((c) => hasInProgress(c.analysisCounts)) ? POLL_INTERVAL_MS : false,
  });
}

/** 과목 상세 08: 주차 목록 */
export function useCourseWeeks(courseId: string | undefined) {
  return useQuery({
    queryKey: queryKeys.courseWeeks(courseId ?? ''),
    queryFn: () => api.getCourseWeeks(courseId!),
    enabled: !!courseId,
    refetchInterval: (q) =>
      q.state.data?.weeks.some((w) => hasInProgress(w.analysisCounts) || w.summaryStatus === 'generating')
        ? POLL_INTERVAL_MS
        : false,
  });
}

function weekNeedsPolling(week: WeekDetail | undefined) {
  return !!week && (hasInProgress(week.analysisCounts) || week.summary.status === 'generating');
}

/**
 * 주차 상세 11: 공통 사진, 전체 텍스트, 통합 요약.
 * 화면에서 바로 쓸 수 있도록 전체 텍스트 블록과 요약 상태를 함께 계산해 둡니다.
 */
export function useWeekDetail(courseId: string | undefined, weekNumber: number | undefined) {
  const query = useQuery({
    queryKey: queryKeys.weekDetail(courseId ?? '', weekNumber ?? 0),
    queryFn: () => api.getWeekDetail(courseId!, weekNumber!),
    enabled: !!courseId && weekNumber !== undefined,
    refetchInterval: (q) => (weekNeedsPolling(q.state.data) ? POLL_INTERVAL_MS : false),
  });

  const derived = useMemo(() => {
    const week = query.data;
    if (!week) return null;
    const summaryAvailability = getMaterialAvailability(week, 'summary');
    const { status } = week.summary;
    const inProgress = hasInProgress(week.analysisCounts);
    return {
      isEmpty: week.photos.length === 0,
      /** 전체 텍스트 탭: 사진별 블록 (분석 상태별로 화면에서 처리, 원본 확인 링크용 photo 포함) */
      fullTextBlocks: buildFullTextBlocks(week),
      analysisInProgress: inProgress,
      failedPhotoIds: week.photos.filter((p) => p.analysisStatus === 'failed').map((p) => p.id),
      summary: {
        status,
        isStale: summaryAvailability.available && summaryAvailability.stale,
        /** 분석이 모두 끝나야 요약 생성 가능 (MVP 기준) */
        canGenerate:
          week.photos.length > 0 &&
          week.analysisCounts.completed === week.photos.length &&
          status !== 'generating' &&
          !(status === 'completed' && week.summary.basedOnVersion === week.contentVersion),
        generateLabel: week.summary.text ? '요약 갱신' : '요약 생성',
        blockedReason: inProgress
          ? '분석이 끝나면 요약할 수 있어요.'
          : week.analysisCounts.failed > 0
            ? '분석에 실패한 사진을 다시 시도해 주세요.'
            : null,
      },
    };
  }, [query.data]);

  return { ...query, derived };
}

/** 갤러리 보기 07-A: 날짜별 그룹 + 과목 필터 */
export function useGalleryPhotos(semesterId: string | undefined, courseId?: string) {
  const query = useQuery({
    queryKey: queryKeys.gallery(semesterId ?? '', courseId),
    queryFn: () => api.listGalleryPhotos(semesterId!, courseId),
    enabled: !!semesterId,
  });
  const groups = useMemo(() => (query.data ? groupPhotosByDate(query.data.photos) : []), [query.data]);
  return { ...query, groups };
}

/** 사진 상세 12 */
export function usePhoto(photoId: string | undefined) {
  return useQuery({
    queryKey: queryKeys.photo(photoId ?? ''),
    queryFn: () => api.getPhoto(photoId!),
    enabled: !!photoId,
    refetchInterval: (q) =>
      q.state.data && (q.state.data.analysisStatus === 'pending' || q.state.data.analysisStatus === 'processing')
        ? POLL_INTERVAL_MS
        : false,
  });
}
