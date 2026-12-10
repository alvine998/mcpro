const yauzl = require('yauzl');
const { ApiError } = require('./http');

const maxExpandedBytes = 24 * 1024 * 1024;
function validateWorkbook(buffer) {
  return new Promise((resolve, reject) => {
    yauzl.fromBuffer(buffer, { lazyEntries: true, validateEntrySizes: true }, (error, zip) => {
      if (error) return reject(new ApiError(422, 'Berkas Excel tidak valid.'));
      let entries = 0;
      let expanded = 0;
      let content = 0;
      function invalid() {
        zip.close();
        reject(new ApiError(422, 'Arsip Excel tidak valid atau terlalu besar.'));
      }
      zip.once('error', invalid);
      zip.once('end', resolve);
      zip.on('entry', entry => {
        entries += 1;
        expanded += entry.uncompressedSize;
        if (entries > 200 || expanded > maxExpandedBytes) return invalid();
        zip.openReadStream(entry, (error, stream) => {
          if (error) return invalid();
          stream.once('error', invalid);
          stream.once('end', () => zip.readEntry());
          stream.on('data', chunk => {
            content += chunk.length;
            if (content > maxExpandedBytes) {
              stream.destroy();
              invalid();
            }
          });
        });
      });
      zip.readEntry();
    });
  });
}
module.exports = { validateWorkbook };
