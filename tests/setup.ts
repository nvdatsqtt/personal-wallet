import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { afterEach } from "vitest";

// Dọn dẹp DOM và bộ nhớ giả lập sau mỗi test case để tránh rò rỉ dữ liệu
afterEach(() => {
  cleanup();
  if (typeof window !== "undefined" && window.localStorage) {
    window.localStorage.clear();
  }
});
