import { ApiError, setTransport } from "../../src/api/client";
import { setUploadTransport } from "../../src/publishing/upload";
import { mockFetch, mockStoragePut } from "./server";
import "./socket";

setTransport(mockFetch);
setUploadTransport(async (...args) => {
  try {
    await mockStoragePut(...args);
  } catch (error) {
    if (error instanceof Error && "code" in error && "status" in error) {
      throw new ApiError(
        Number(error.status),
        String(error.code),
        error.message,
      );
    }
    throw error;
  }
});

await import("../../src/main");
