const {
  withAppBuildGradle,
  withProjectBuildGradle,
} = require('@expo/config-plugins');

const PROJECT_MARKER = '// withWindowsLongPathBuild:subprojects';
const APP_CMAKE_ARGS_MARKER = '// withWindowsLongPathBuild:cmake-args';
const APP_STAGING_DIR_MARKER = '// withWindowsLongPathBuild:staging-dir';

const PROJECT_SNIPPET = `
${PROJECT_MARKER}
if (System.getProperty('os.name', '').toLowerCase(java.util.Locale.ROOT).contains('win')) {
  subprojects { subproject ->
    subproject.plugins.withId('com.android.library') {
      subproject.android.externalNativeBuild.cmake.buildStagingDirectory = file("\${System.getProperty('java.io.tmpdir')}/x/\${Integer.toHexString(subproject.name.hashCode())}")
    }
  }
}
`;

const APP_CMAKE_ARGS_SNIPPET = `        ${APP_CMAKE_ARGS_MARKER}
        if (System.getProperty('os.name', '').toLowerCase(java.util.Locale.ROOT).contains('win')) {
            externalNativeBuild {
                cmake {
                    arguments "-DCMAKE_OBJECT_PATH_MAX=250"
                }
            }
        }`;

const APP_STAGING_DIR_SNIPPET = `    ${APP_STAGING_DIR_MARKER}
    if (System.getProperty('os.name', '').toLowerCase(java.util.Locale.ROOT).contains('win')) {
        externalNativeBuild {
            cmake {
                buildStagingDirectory = file("\${System.getProperty('java.io.tmpdir')}/a")
            }
        }
    }`;

function patchProjectBuildGradle(contents) {
  if (contents.includes(PROJECT_MARKER)) {
    return contents;
  }
  return `${contents.trimEnd()}\n${PROJECT_SNIPPET}`;
}

function patchAppBuildGradle(contents) {
  let updated = contents;

  if (!updated.includes(APP_CMAKE_ARGS_MARKER)) {
    const defaultConfigAnchor = /(defaultConfig\s*\{[\s\S]*?)(\r?\n\s*\})/;
    if (defaultConfigAnchor.test(updated)) {
      updated = updated.replace(
        defaultConfigAnchor,
        `$1\n${APP_CMAKE_ARGS_SNIPPET}$2`,
      );
    }
  }

  if (!updated.includes(APP_STAGING_DIR_MARKER)) {
    const androidResourcesAnchor = /(androidResources\s*\{[\s\S]*?\r?\n\s*\})/;
    if (androidResourcesAnchor.test(updated)) {
      updated = updated.replace(
        androidResourcesAnchor,
        `$1\n${APP_STAGING_DIR_SNIPPET}`,
      );
    } else {
      const androidBlockAnchor = /(android\s*\{[\s\S]*?)(\r?\n\}\r?\n)/;
      if (androidBlockAnchor.test(updated)) {
        updated = updated.replace(
          androidBlockAnchor,
          `$1\n${APP_STAGING_DIR_SNIPPET}$2`,
        );
      }
    }
  }

  return updated;
}

/**
 * Local Expo config plugin that keeps Android CMake staging directories short
 * and caps CMake object path lengths on Windows so deep worktree paths build
 * cleanly after `npx expo prebuild --clean`.
 */
function withWindowsLongPathBuild(config) {
  let result = withProjectBuildGradle(config, (cfg) => {
    if (cfg.modResults.language === 'groovy') {
      cfg.modResults.contents = patchProjectBuildGradle(cfg.modResults.contents);
    }
    return cfg;
  });

  result = withAppBuildGradle(result, (cfg) => {
    if (cfg.modResults.language === 'groovy') {
      cfg.modResults.contents = patchAppBuildGradle(cfg.modResults.contents);
    }
    return cfg;
  });

  return result;
}

withWindowsLongPathBuild.patchProjectBuildGradle = patchProjectBuildGradle;
withWindowsLongPathBuild.patchAppBuildGradle = patchAppBuildGradle;

module.exports = withWindowsLongPathBuild;
