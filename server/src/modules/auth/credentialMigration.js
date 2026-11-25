import Target from '../targets/target.model.js';
import TestRun from '../tests/testRun.model.js';
import {
  isEncryptedSecret,
  isSensitiveHeader,
  protectHeaderValue,
  protectRequestBody,
  protectSensitiveQuery,
} from '../../shared/utils/secretVault.js';

/** Encrypts sensitive header values written by versions before credential encryption. */
export async function migrateLegacyCredentials() {
  let targetsUpdated = 0;
  let testRunsUpdated = 0;

  for await (const target of Target.find({}).cursor()) {
    let changed = false;
    for (const header of target.defaultHeaders || []) {
      if (isSensitiveHeader(header.key, header.isSecret) && !isEncryptedSecret(header.value)) {
        header.value = protectHeaderValue(header.key, header.value, header.isSecret);
        changed = true;
      }
    }
    if (changed) {
      await target.save();
      targetsUpdated += 1;
    }
  }

  for await (const testRun of TestRun.find({}).cursor()) {
    const headers = testRun.configuration?.headers;
    let changed = false;
    if (headers) {
      for (const [key, value] of headers.entries()) {
        const explicitlySecret = testRun.configuration.secretHeaders?.some((name) => name.toLowerCase() === key.toLowerCase());
        if (isSensitiveHeader(key, explicitlySecret) && !isEncryptedSecret(value)) {
          headers.set(key, protectHeaderValue(key, value));
          changed = true;
        }
      }
    }
    if (testRun.configuration?.endpoint) {
      const protectedEndpoint = protectSensitiveQuery(
        testRun.configuration.endpoint,
        testRun.configuration.secretQueryNames || []
      );
      if (protectedEndpoint !== testRun.configuration.endpoint) {
        testRun.configuration.endpoint = protectedEndpoint;
        changed = true;
      }
    }
    if (testRun.configuration?.body && !isEncryptedSecret(testRun.configuration.body)) {
      testRun.configuration.body = protectRequestBody(testRun.configuration.body);
      changed = true;
    }
    if (changed) {
      await testRun.save();
      testRunsUpdated += 1;
    }
  }

  return { targetsUpdated, testRunsUpdated };
}

export default { migrateLegacyCredentials };
