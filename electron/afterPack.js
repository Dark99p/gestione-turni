const { flipFuses, FuseVersion, FuseV1Options } = require('@electron/fuses');
const path = require('path');

exports.default = async function(context) {
  const { electronPlatformName, appOutDir } = context;
  const productName = context.packager.appInfo.productName;
  const ext = electronPlatformName === 'win32' ? '.exe' : '';
  const exePath = path.join(appOutDir, `${productName}${ext}`);

  await flipFuses(exePath, {
    version: FuseVersion.V1,
    [FuseV1Options.EnableEmbeddedAsarIntegrityValidation]: false,
  });
};
