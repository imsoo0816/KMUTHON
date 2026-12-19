import { QueryClient } from '@tanstack/react-query';
import { ApiError } from './client';

/**
 * 앱 전역 QueryClient. main.tsx(Codex 담당)에서
 * <QueryClientProvider client={queryClient}>로 감싸 주세요.
 */
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      retry: (failureCount, error) => {
        // 인증·존재하지 않는 자료·형식 오류는 재시도하지 않음
        if (error instanceof ApiError && error.status >= 400 && error.status < 500) return false;
        return failureCount < 2;
      },
      refetchOnWindowFocus: true,
    },
    mutations: {
      retry: false,
    },
  },
});
