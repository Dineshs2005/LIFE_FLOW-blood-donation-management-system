import axios from 'axios';

const baseURL = import.meta.env.VITE_API_BASE_URL || '/api';

// Held strictly in JS memory rather than localStorage/sessionStorage
let inMemoryToken: string | null = null;

export function setAuthToken(token: string | null): void {
  inMemoryToken = token;
}

export function getAuthToken(): string | null {
  return inMemoryToken;
}

export const api = axios.create({
  baseURL,
  headers: {
    'Content-Type': 'application/json',
  },
});

api.interceptors.request.use((config) => {
  if (inMemoryToken) {
    config.headers.Authorization = `Bearer ${inMemoryToken}`;
  }
  return config;
});

export function extractErrorMessage(err: unknown): string {
  if (axios.isAxiosError(err)) {
    const data = err.response?.data as { message?: string; validationErrors?: Record<string, string> } | undefined;
    if (data?.validationErrors) {
      const first = Object.entries(data.validationErrors)[0];
      if (first) return `${first[0]}: ${first[1]}`;
    }
    if (data?.message) return data.message;
    return err.message;
  }
  return err instanceof Error ? err.message : 'Unexpected error occurred';
}
