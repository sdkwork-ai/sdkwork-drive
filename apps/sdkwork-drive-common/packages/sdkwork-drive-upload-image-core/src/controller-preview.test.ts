import assert from 'node:assert/strict';
import { test, type TestContext } from 'node:test';
import { DriveUploadImageController } from './controller';
import { byteFile } from './test-support';
import type { DriveUploadImageService, DriveUploadImageValue } from './types';
function driveValue(id: string): DriveUploadImageValue {
  return { uri: `drive://spaces/space/nodes/${id}`, source: 'drive', metadata: { drive: { nodeId: id, spaceId: 'space' } } };
}
test('startup hydration must not replace a local preview of the next selection', async (context: TestContext) => {
  let finish!: (url:string)=>void;
  let created=0;
  const service: DriveUploadImageService={upload:async()=>driveValue('new'), resolvePreview:()=>new Promise(resolve=>{finish=resolve;})};
  const controller=new DriveUploadImageController({service,resolveAppResourceId:()=> 'site',previewUrls:{createObjectUrl:()=>`blob:local-${++created}`,revokeObjectUrl:()=>{}}});
  context.after(()=>controller.destroy());
  controller.setValues([driveValue('old')]);
  await Promise.resolve();
  const uploading=controller.addFiles([byteFile(10)]);
  await Promise.resolve();
  finish('https://cdn.example.test/hydrated.png');
  await Promise.resolve();
  await uploading;
  assert.equal(controller.getSnapshot().items[0]?.status,'uploaded');
  const preview=controller.getSnapshot().items[0]?.previewUrl;
  assert.equal(preview,'blob:local-1');
});
