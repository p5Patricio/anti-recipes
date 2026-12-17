import { describe, expect, it } from '@jest/globals';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const plugin = require('../../plugins/withWindowsLongPathBuild') as {
  patchProjectBuildGradle: (contents: string) => string;
  patchAppBuildGradle: (contents: string) => string;
};

describe('withWindowsLongPathBuild config plugin', () => {
  it('patches project build.gradle with short subproject staging dir and is idempotent', () => {
    const sample = `apply plugin: "expo-root-project"\napply plugin: "com.facebook.react.rootproject"\n`;
    const once = plugin.patchProjectBuildGradle(sample);
    expect(once).toContain('buildStagingDirectory');
    expect(once).toContain("System.getProperty('java.io.tmpdir')}/x/");
    expect(once).toContain("contains('win')");
    expect(plugin.patchProjectBuildGradle(once)).toBe(once);
  });

  it('patches app/build.gradle with CMAKE_OBJECT_PATH_MAX=250 and short staging dir idempotently', () => {
    const sample = `android {
    defaultConfig {
        applicationId 'com.antirecipes.app'
        versionName "1.0.0"
    }
    androidResources {
        ignoreAssetsPattern '!.svn'
    }
}
`;
    const once = plugin.patchAppBuildGradle(sample);
    expect(once).toContain('-DCMAKE_OBJECT_PATH_MAX=250');
    expect(once).toContain("System.getProperty('java.io.tmpdir')}/a");
    expect(plugin.patchAppBuildGradle(once)).toBe(once);
  });
});
