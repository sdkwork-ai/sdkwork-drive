import assert from "node:assert/strict";
import { test } from "node:test";
import { DriveUploadImageController } from "./controller";
import { createDriveUploadImageService } from "./service";
import {
  avatarDeclaration,
  byteFile,
  recordingUploader,
} from "./test-support";
import type {
  DriveUploadImageProgress,
  DriveUploadImageService,
  DriveUploadImageValue,
} from "./types";

const nullPreviews = {
  createObjectUrl: () => null,
  revokeObjectUrl: () => undefined,
};

function scriptedService(
  handler: (input: {
    file: { name?: string | undefined; size: number };
    appResourceId: string;
    onProgress?: (progress: DriveUploadImageProgress) => void;
  }) => Promise<DriveUploadImageValue>,
): DriveUploadImageService {
  return {
    upload: (input) =>
      handler({
        file: { name: input.file.name, size: input.file.size },
        appResourceId: input.appResourceId,
        ...(input.onProgress === undefined
          ? {}
          : { onProgress: input.onProgress }),
      }),
    resolvePreview: () => Promise.resolve(null),
  };
}

function driveValue(nodeId: string): DriveUploadImageValue {
  return {
    uri: `drive://spaces/space_1/nodes/${nodeId}`,
    source: "drive",
    metadata: { drive: { spaceId: "space_1", nodeId, originalFileName: `${nodeId}.png` } },
  };
}

test("rejects invalid files and keeps the reason on the item", async () => {
  const rejections: string[] = [];
  const controller = new DriveUploadImageController({
    service: scriptedService(() => Promise.resolve(driveValue("n"))),
    previewUrls: nullPreviews,
    maxSizeBytes: 1024,
    onRejected: ({ code }) => rejections.push(code),
  });

  await controller.addFiles([byteFile(2048)]);
  const snapshot = controller.getSnapshot();
  assert.equal(snapshot.items.length, 1);
  assert.equal(snapshot.items[0]?.status, "rejected");
  assert.equal(snapshot.items[0]?.rejectionCode, "file-too-large");
  assert.deepEqual(rejections, ["file-too-large"]);
  assert.equal(controller.getValues().length, 0);
  controller.destroy();
});

test("defers the upload when no entity anchor is available (persist-first)", async () => {
  const uploads: string[] = [];
  const controller = new DriveUploadImageController({
    service: scriptedService((input) => {
      uploads.push(input.appResourceId);
      return Promise.resolve(driveValue(`node_${uploads.length}`));
    }),
    previewUrls: nullPreviews,
  });

  await controller.addFiles([byteFile(8)]);
  assert.equal(controller.getSnapshot().hasPending, true);
  assert.equal(uploads.length, 0);

  const values = await controller.uploadPending({ appResourceId: "user_01" });
  assert.deepEqual(uploads, ["user_01"]);
  assert.equal(values.length, 1);
  assert.equal(controller.getSnapshot().items[0]?.status, "uploaded");
  controller.destroy();
});

test("uploads automatically once the anchor resolver supplies an id", async () => {
  const uploads: string[] = [];
  const uploadedSets: string[][] = [];
  const controller = new DriveUploadImageController({
    service: scriptedService((input) => {
      uploads.push(input.appResourceId);
      input.onProgress?.({
        uploadedBytes: 4,
        totalBytes: 8,
        uploadedPartsCount: 1,
        totalParts: 1,
        status: "completed",
        percent: 100,
      });
      return Promise.resolve(driveValue(`node_${uploads.length}`));
    }),
    previewUrls: nullPreviews,
    resolveAppResourceId: () => "user_42",
    onUploaded: (values) => uploadedSets.push(values.map((value) => value.uri)),
  });

  await controller.addFiles([byteFile(8)]);
  assert.deepEqual(uploads, ["user_42"]);
  assert.equal(controller.getSnapshot().isUploading, false);
  assert.equal(controller.getValues().length, 1);
  assert.equal(uploadedSets.length, 1);
  controller.destroy();
});

test("single-field mode replaces the stored image on a new pick", async () => {
  let counter = 0;
  const controller = new DriveUploadImageController({
    service: scriptedService(() => {
      counter += 1;
      return Promise.resolve(driveValue(`node_${counter}`));
    }),
    previewUrls: nullPreviews,
    resolveAppResourceId: () => "user_01",
  });

  await controller.addFiles([byteFile(8, { name: "first.png" })]);
  assert.deepEqual(controller.getValues().map((value) => value.uri), [
    "drive://spaces/space_1/nodes/node_1",
  ]);
  await controller.addFiles([byteFile(8, { name: "second.png" })]);
  assert.deepEqual(controller.getValues().map((value) => value.uri), [
    "drive://spaces/space_1/nodes/node_2",
  ]);
  assert.equal(controller.getSnapshot().items.length, 1);
  controller.destroy();
});

test("multi mode enforces maxFiles with a too-many-files rejection", async () => {
  let counter = 0;
  const rejections: string[] = [];
  const controller = new DriveUploadImageController({
    service: scriptedService(() => {
      counter += 1;
      return Promise.resolve(driveValue(`node_${counter}`));
    }),
    previewUrls: nullPreviews,
    maxFiles: 2,
    replaceOnMax: false,
    resolveAppResourceId: () => "user_01",
    onRejected: ({ code }) => rejections.push(code),
  });

  await controller.addFiles([byteFile(8), byteFile(8), byteFile(8)]);
  await controller.uploadPending();
  assert.equal(controller.getValues().length, 2);
  assert.deepEqual(rejections, ["too-many-files"]);
  controller.destroy();
});

test("upload failures surface typed state and retry recovers", async () => {
  let attempts = 0;
  const failures: string[] = [];
  const controller = new DriveUploadImageController({
    service: scriptedService(() => {
      attempts += 1;
      if (attempts === 1) {
        return Promise.reject(new Error("provider unreachable"));
      }
      return Promise.resolve(driveValue("node_ok"));
    }),
    previewUrls: nullPreviews,
    onFailed: ({ error }) => failures.push(error.code),
  });

  await controller.addFiles([byteFile(8)]);
  assert.equal(controller.getSnapshot().hasPending, true);
  await assert.rejects(
    controller.uploadPending({ appResourceId: "user_01" }),
    (error: unknown) => error instanceof Error && error.message === "provider unreachable",
  );
  const failed = controller.getSnapshot().items[0];
  assert.equal(failed?.status, "error");
  assert.equal(failed?.errorMessage, "provider unreachable");
  assert.deepEqual(failures, ["upload-failed"]);

  await controller.retryItem(failed?.id ?? "");
  assert.equal(controller.getValues().length, 1);
  assert.equal(controller.getSnapshot().items[0]?.status, "uploaded");
  controller.destroy();
});

test("setValues round-trips parent onChange without losing transient previews", async () => {
  const uploader = recordingUploader();
  const service = createDriveUploadImageService({ uploader, declaration: avatarDeclaration });
  const controller = new DriveUploadImageController({
    service,
    previewUrls: nullPreviews,
    resolveAppResourceId: () => "user_01",
  });

  const emitted: string[] = [];
  controller.subscribe(() => {
    for (const value of controller.getValues()) {
      if (!emitted.includes(value.uri)) {
        emitted.push(value.uri);
      }
    }
  });

  await controller.addFiles([byteFile(4)]);
  assert.equal(uploader.recorded.length, 1);
  const value = controller.getValues()[0];
  assert.ok(value !== undefined);

  // Parent stores the value and feeds it back through the controlled prop.
  controller.setValues([value]);
  assert.equal(controller.getSnapshot().items.length, 1);
  assert.equal(controller.getSnapshot().items[0]?.status, "uploaded");
  assert.deepEqual(emitted, [value.uri]);

  // A different external value replaces the displayed set.
  controller.setValues([driveValue("node_external")]);
  assert.deepEqual(controller.getValues().map((candidate) => candidate.uri), [
    "drive://spaces/space_1/nodes/node_external",
  ]);
  controller.destroy();
});

test("resolvePreview fills previews for externally-loaded drive values", async () => {
  const controller = new DriveUploadImageController({
    service: {
      upload: () => Promise.resolve(driveValue("unused")),
      resolvePreview: (input) =>
        Promise.resolve(input.uri.includes("node_loaded") ? "data:image/png;base64,AAA" : null),
    },
    previewUrls: nullPreviews,
  });

  controller.setValues([driveValue("node_loaded")]);
  assert.equal(controller.getSnapshot().items[0]?.previewUrl, null);
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.equal(controller.getSnapshot().items[0]?.previewUrl, "data:image/png;base64,AAA");
  controller.destroy();
});

test("removing an uploaded item shrinks values and notifies", () => {
  const controller = new DriveUploadImageController({
    service: scriptedService(() => Promise.resolve(driveValue("node_keep"))),
    previewUrls: nullPreviews,
  });
  controller.setValues([driveValue("node_a"), driveValue("node_b")]);
  const firstItem = controller.getSnapshot().items[0];
  assert.ok(firstItem !== undefined);
  controller.removeItem(firstItem.id);
  assert.deepEqual(controller.getValues().map((value) => value.uri), [
    "drive://spaces/space_1/nodes/node_b",
  ]);
  controller.destroy();
});

test("destroy aborts in-flight work and rejects later use", async () => {
  let aborted = false;
  const controller = new DriveUploadImageController({
    service: {
      upload: (input) =>
        new Promise((_resolve, reject) => {
          input.signal?.addEventListener("abort", () => {
            aborted = true;
            reject(new Error("aborted"));
          });
        }),
      resolvePreview: () => Promise.resolve(null),
    },
    previewUrls: nullPreviews,
    resolveAppResourceId: () => "user_01",
  });

  const adding = controller.addFiles([byteFile(8)]);
  await new Promise((resolve) => setTimeout(resolve, 0));
  controller.destroy();
  await adding;
  assert.equal(aborted, true);
  await assert.rejects(async () => controller.uploadPending(), /destroyed/);
  assert.equal(controller.getSnapshot().items.length, 0);
});

test("retry uploads only the failed pending item, not the other parked picks", async () => {
  let attempt = 0;
  const uploaded: string[] = [];
  const controller = new DriveUploadImageController({
    service: scriptedService((input) => {
      attempt += 1;
      if (attempt === 1) return Promise.reject(new Error("network interruption"));
      uploaded.push(input.file.name ?? "");
      return Promise.resolve(driveValue(`node_${attempt}`));
    }),
    previewUrls: nullPreviews,
    maxFiles: 2,
    replaceOnMax: false,
  });
  await controller.addFiles([
    byteFile(4, { name: "first.png" }),
    byteFile(4, { name: "second.png" }),
  ]);
  const failed = controller.getSnapshot().items[0];
  assert.ok(failed !== undefined);
  await assert.rejects(controller.uploadPending({ appResourceId: "user_retry" }));
  assert.equal(controller.getSnapshot().items.find((item) => item.fileName === "second.png")?.status, "pending");
  assert.equal(controller.getValues().length, 0);
  await controller.retryItem(failed.id);
  assert.deepEqual(uploaded, ["first.png"]);
  assert.deepEqual(controller.getValues().map((value) => value.metadata?.drive?.nodeId), ["node_2"]);
  assert.equal(controller.getSnapshot().items.find((item) => item.fileName === "second.png")?.status, "pending");
  await controller.uploadPending({ appResourceId: "user_02" });
  assert.deepEqual(uploaded, ["first.png", "second.png"]);
  assert.equal(controller.getValues().length, 2);
  controller.destroy();
});

test("an interrupted upload rejecting after replacement does not enter retry state", async () => {
  let settleFirst!: (value: DriveUploadImageValue) => void;
  let rejectFirst!: (error: Error) => void;
  let settleSecond!: (value: DriveUploadImageValue) => void;
  const first = new Promise<DriveUploadImageValue>((resolve, reject) => { settleFirst = resolve; rejectFirst = reject; });
  const second = new Promise<DriveUploadImageValue>((resolve) => { settleSecond = resolve; });
  const uploads = [first, second];
  const started: string[] = [];
  const errors: string[] = [];
  const controller = new DriveUploadImageController({
    service: scriptedService((input) => {
      started.push(input.file.name ?? "");
      return uploads.shift()!;
    }),
    previewUrls: nullPreviews,
    maxFiles: 1,
    replaceOnMax: true,
    onFailed: ({ error }) => errors.push(error.code),
  });
  await controller.addFiles([byteFile(4, { name: "first.png" })]);
  const firstUpload = controller.uploadPending({ appResourceId: "user_1" });
  for (let tick = 0; tick < 100 && started.length !== 1; tick++) {
    await new Promise((resolve) => setTimeout(resolve, 1));
  }
  assert.deepEqual(started, ["first.png"]);
  await controller.addFiles([byteFile(4, { name: "second.png" })]);
  assert.deepEqual(started, ["first.png"]);
  const nextUpload = controller.uploadPending({ appResourceId: "user_1" });
  // The older queue turn must not pick up the later selection as its own work.
  assert.deepEqual(started, ["first.png"]);
  assert.equal(controller.getSnapshot().items[0]?.status, "pending");
  const later = controller.retryItem("image-2");
  assert.equal(controller.getSnapshot().items[0]?.status, "pending");
  const laterUpload = controller.uploadPending({ appResourceId: "user_1" });
  assert.equal(controller.getSnapshot().items[0]?.status, "pending");
  // The old queue turn has yielded; the new selection remains pending until
  // that turn (and its stale result) can no longer claim the new selection.
  assert.deepEqual(started, ["first.png"]);
  rejectFirst(new Error("transport failed after replacement"));
  await Promise.race([firstUpload, new Promise((_, reject) => setTimeout(() => reject(new Error("old upload did not settle")), 1000))]);
  settleSecond(driveValue("node-new"));
  await Promise.race([laterUpload, new Promise((_, reject) => setTimeout(() => reject(new Error("replacement upload did not settle")), 1000))]);
  await Promise.race([later, new Promise((_, reject) => setTimeout(() => reject(new Error("later request did not settle")), 1000))]);
  await Promise.race([nextUpload, new Promise((_, reject) => setTimeout(() => reject(new Error("old queue turn did not settle")), 1000))]);
  const snapshot = controller.getSnapshot();
  assert.equal(snapshot.items.length, 1);
  assert.equal(snapshot.items[0]?.status, "uploaded");
  assert.deepEqual(snapshot.values.map((value) => value.uri), [driveValue("node-new").uri]);
  assert.deepEqual(errors, []);
  controller.destroy();
});

test("setValues cancels active selections before resyncing to a persisted resource", async () => {
  let settle!: (value: DriveUploadImageValue) => void;
  let aborted = false;
  const controller = new DriveUploadImageController({
    service: {
      upload: (input) => {
        input.signal?.addEventListener("abort", () => { aborted = true; });
        return new Promise<DriveUploadImageValue>((resolve) => { settle = resolve; });
      },
      resolvePreview: () => Promise.resolve(null),
    },
    previewUrls: { createObjectUrl: () => "blob:old-pick", revokeObjectUrl: () => undefined },
  });
  await controller.addFiles([byteFile(4, { name: "new.png" })]);
  const upload = controller.uploadPending({ appResourceId: "user_1" });
  // Controlled subscribers attach after uploadPending starts. Its initial
  // pending snapshot is read by the effect; progress must not churn that queue.
  controller.getSnapshot();
  for (let tick = 0; tick < 100 && !settle; tick++) await new Promise((resolve) => setTimeout(resolve, 1));
  assert.equal(controller.getSnapshot().items[0]?.status, "uploading");
  const submitted: DriveUploadImageValue = { uri: "placeholder:selected", source: "drive", metadata: { drive: { originalFileName: "new.png", spaceId: "space_1", nodeId: "node_placeholder" } } };
  // The controlled field's first render repeats the placeholder URI. This
  // must not call setValues on the live controller to restart its upload.
  const before = controller.getSnapshot();
  controller.setValues([]);
  assert.equal(controller.getSnapshot(), before, 'blank unchanged snapshot must be stable for useSyncExternalStore');
  assert.equal(controller.getSnapshot().items[0]?.status, "uploading");
  assert.equal(controller.getSnapshot().items[0]?.fileName, submitted.metadata?.drive?.originalFileName, 'in-flight placeholder must remain attached to its actual selection');
  // Delayed parent props from before the controlled picker attached are not
  // a request to cancel the newly selected upload.
  controller.setValues([driveValue("node-before-pick")]);
  assert.equal(aborted, false);
  assert.equal(controller.getSnapshot().items[0]?.status, "uploading");
  controller.setValues([driveValue("node-saved-b")]);
  assert.equal(aborted, false, 'parent prop sync cannot replace an active selection');
  settle(driveValue("node-old-request"));
  await upload;
  assert.equal(controller.getSnapshot().items.length, 1);
  assert.equal(controller.getSnapshot().items[0]?.status, "uploaded");
  assert.equal(controller.getValues()[0]?.uri, driveValue("node-old-request").uri);
  controller.setValues([driveValue("node-saved-b")]);
  assert.equal(controller.getValues()[0]?.uri, driveValue("node-saved-b").uri);
  controller.destroy();
});

test("clearing a destroyed controller is a no-op (StrictMode remount cleanup)", async () => {
  const controller = new DriveUploadImageController({
    service: scriptedService(() => Promise.resolve(driveValue("node_clear"))),
    previewUrls: nullPreviews,
  });

  controller.destroy();
  assert.doesNotThrow(() => controller.clear());
  assert.equal(controller.getSnapshot().items.length, 0);
});
