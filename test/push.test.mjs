import test from "node:test";
import assert from "node:assert/strict";
import { naarBase64url, vanBase64url, versleutel } from "../worker/push.mjs";

test("versleutelen geeft precies het voorbeeld uit de standaard (RFC 8291, hoofdstuk 5)", async () => {
  const publiek = "BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8";
  const punt = vanBase64url(publiek);
  const jwk = {
    kty: "EC", crv: "P-256", ext: true,
    x: naarBase64url(punt.slice(1, 33)), y: naarBase64url(punt.slice(33)),
    d: "yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw",
  };
  const EC = { name: "ECDH", namedCurve: "P-256" };
  const uitkomst = await versleutel("When I grow up, I want to be a watermelon", {
    p256dh: "BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4",
    auth: "BTBZMqHH6r4Tts7J_aSIgg",
  }, {
    salt: vanBase64url("DGv6ra1nlYgDCS1FRnbzlw"),
    paar: {
      publicKey: await crypto.subtle.importKey("raw", punt, EC, true, []),
      privateKey: await crypto.subtle.importKey("jwk", jwk, EC, false, ["deriveBits"]),
    },
  });
  assert.equal(naarBase64url(uitkomst), "DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN");
});
