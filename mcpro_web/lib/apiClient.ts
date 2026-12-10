"use client";

import axios from "axios";
import { useEffect, useReducer, useState } from "react";
import toast from "react-hot-toast";
import type { Envelope, PaginationMeta, ToastType } from "./models";

type QueryValue = string | number | boolean | null | undefined;
type Query = Record<string, QueryValue>;

export const apiClient = axios.create({
  baseURL: "/api/v1",
  allowAbsoluteUrls: false,
  timeout: 20000,
  headers: { Accept: "application/json" },
});

apiClient.interceptors.response.use(undefined, (error: unknown) => {
  if (axios.isAxiosError(error) && error.response?.status === 401
    && !error.config?.url?.startsWith("/auth/")
    && typeof window !== "undefined" && window.location.pathname !== "/login") {
    window.location.replace("/login?expired=1");
  }
  return Promise.reject(error);
});

class ApiResponseError extends Error {
  constructor(message: string, readonly toastType: ToastType) {
    super(message);
  }
}

function readEnvelope<T>(envelope: Envelope<T>): Envelope<T> {
  if (!envelope.success) throw new ApiResponseError(envelope.message, envelope.toastType);
  return envelope;
}

export function errorMessage(error: unknown) {
  if (axios.isAxiosError(error)) return error.response?.data?.message ?? "Koneksi ke layanan gagal. Coba lagi.";
  return error instanceof Error ? error.message : "Terjadi kesalahan. Coba lagi.";
}

export function notify(message: string, type: ToastType = "info") {
  if (type === "success") toast.success(message);
  else if (type === "error") toast.error(message);
  else toast(message, { icon: type === "warning" ? "⚠" : "ℹ" });
}

export async function getData<T>(path: string, params?: Query): Promise<T> {
  const { data } = await apiClient.get<Envelope<T>>(path, { params });
  return readEnvelope(data).data;
}

export async function mutate<T>(method: "post" | "put" | "patch" | "delete", path: string, data?: unknown): Promise<T> {
  try {
    const result = await apiClient.request<Envelope<T>>({ method, url: path, data });
    if (result.status === 204) return undefined as T;
    const envelope = readEnvelope(result.data);
    if (envelope.message) notify(envelope.message, envelope.toastType);
    return envelope.data;
  } catch (error) {
    const type = error instanceof ApiResponseError ? error.toastType
      : axios.isAxiosError(error) ? error.response?.data?.toastType : undefined;
    notify(errorMessage(error), type ?? "error");
    throw error;
  }
}

type ReadResult<T> = { key: string; data?: T; error: string | null; pagination?: PaginationMeta };

function useRead<T>(path: string | null, params?: Query) {
  const paramsKey = JSON.stringify(params ?? {});
  const [attempt, reload] = useReducer((value: number) => value + 1, 0);
  const key = JSON.stringify([path, paramsKey, attempt]);
  const [result, setResult] = useState<ReadResult<T>>();
  useEffect(() => {
    if (!path) return;
    const controller = new AbortController();
    apiClient.get<Envelope<T>>(path, { params: JSON.parse(paramsKey), signal: controller.signal })
      .then(({ data }) => {
        const envelope = readEnvelope(data);
        if (!controller.signal.aborted) setResult({ key, data: envelope.data, error: null, pagination: envelope.pagination });
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) setResult({ key, error: errorMessage(error) });
      });
    return () => controller.abort();
  }, [key, paramsKey, path]);
  const current = result?.key === key ? result : undefined;
  return {
    data: current?.data,
    pagination: current?.pagination,
    loading: Boolean(path && !current),
    error: current?.error ?? null,
    reload,
  };
}

export function useData<T>(path: string | null, params?: Query) {
  return useRead<T>(path, params);
}

const emptyList: never[] = [];
export function useList<T>(path: string | null, params?: Query) {
  const result = useRead<T[]>(path, params);
  return { ...result, data: result.data ?? emptyList };
}

export function useDebounce<T>(value: T, delay = 300) {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(value), delay);
    return () => window.clearTimeout(timer);
  }, [delay, value]);
  return debounced;
}
