// Test-only HTTPS front for `next start`, so the suite runs over TLS like production (NFR-4)
// and every browser engine accepts the app's Secure session cookie. Not used outside tests.
import http from "node:http";
import https from "node:https";
import selfsigned from "selfsigned";

const [listenPort, targetPort] = process.argv.slice(2).map(Number);
const pems = await selfsigned.generate([{ name: "commonName", value: "localhost" }], {
  days: 2,
  keySize: 2048,
  extensions: [{ name: "subjectAltName", altNames: [{ type: 2, value: "localhost" }, { type: 7, ip: "127.0.0.1" }] }],
});

https
  .createServer({ key: pems.private, cert: pems.cert }, (req, res) => {
    const upstream = http.request(
      {
        host: "127.0.0.1",
        port: targetPort,
        method: req.method,
        path: req.url,
        headers: { ...req.headers, "x-forwarded-proto": "https", "x-forwarded-host": req.headers.host },
      },
      (up) => {
        res.writeHead(up.statusCode ?? 502, up.headers);
        up.pipe(res);
      },
    );
    upstream.on("error", () => {
      res.writeHead(502);
      res.end("upstream unavailable");
    });
    req.pipe(upstream);
  })
  .listen(listenPort, () => console.log(`https proxy on ${listenPort} -> ${targetPort}`));
