import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../api';
import { queryKeys } from '../api/queryKeys';
import type { ExportMethod, Me } from '../types/api';

/** 현재 사용자. onboardingCompleted로 첫 화면(온보딩/카메라)을 결정합니다. */
export function useMe() {
  return useQuery({ queryKey: queryKeys.me, queryFn: () => api.getMe(), staleTime: 5 * 60_000 });
}

/** 설정 > 기본 내보내기 방식 변경. 내보내기 시트의 일시 선택에는 사용하지 않습니다. */
export function useUpdateDefaultExportMethod() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (method: ExportMethod) => api.updateSettings({ defaultExportMethod: method }),
    onMutate: async (method) => {
      await qc.cancelQueries({ queryKey: queryKeys.me });
      const prev = qc.getQueryData<Me>(queryKeys.me);
      if (prev) qc.setQueryData<Me>(queryKeys.me, { ...prev, defaultExportMethod: method });
      return { prev };
    },
    onError: (_e, _m, ctx) => {
      if (ctx?.prev) qc.setQueryData(queryKeys.me, ctx.prev);
    },
    onSuccess: (me) => qc.setQueryData(queryKeys.me, me),
  });
}
