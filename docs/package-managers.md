# winget

Preparado, sin enviar: `winget install` aún no funciona, y el README no lo menciona. TerraDock se descarga desde la [portada](https://terradock.renzoaguilar.dev) o desde [Releases](https://github.com/RenzoAL7/TerraDock/releases).

`scripts/package-managers.mjs` genera los tres manifiestos a partir del `checksums.txt` de una release. Solo escribe archivos, no publica nada:

```sh
gh release download v0.4.0 --repo RenzoAL7/TerraDock --pattern checksums.txt --dir /tmp/terradock
node scripts/package-managers.mjs v0.4.0 /tmp/terradock/checksums.txt /tmp/terradock
```

## Decisiones

**winget, como zip portable.** [winget-pkgs](https://github.com/microsoft/winget-pkgs/blob/master/doc/FirstContribution.md) pide tres archivos por versión, una versión por pull request, URL fija y aceptar el CLA de Microsoft. No exige firma, pero analiza el binario con antivirus y una persona revisa la propuesta.

**SmartScreen, sin comprobar en Windows.** Según el [código de winget](https://github.com/microsoft/winget-cli/blob/v1.30.320/src/AppInstallerCLICore/Workflows/DownloadFlow.cpp), las descargas de su catálogo con la suma correcta se marcan como sitio de confianza, no como «Internet», así que el aviso no debería salir. En Windows 11, [Smart App Control](https://learn.microsoft.com/windows/apps/package-and-deploy/smartscreen-reputation) puede bloquear igualmente un programa sin firmar.

## Activar winget

1. En Windows, valida y prueba los manifiestos generados (`winget settings` necesita una terminal de administrador):

   ```powershell
   winget settings --enable LocalManifestFiles
   winget validate --manifest winget\manifests\r\RenzoAL7\TerraDock\0.4.0
   winget install --manifest winget\manifests\r\RenzoAL7\TerraDock\0.4.0
   ```

2. Envía a mano el primer pull request a `microsoft/winget-pkgs` y acepta el CLA con tu cuenta.
3. Cuando lo acepten, crea un token clásico con el permiso `public_repo` ([wingetcreate no admite los *fine-grained*](https://github.com/microsoft/winget-create/blob/main/doc/token.md)) y guárdalo como secreto `WINGET_CREATE_GITHUB_TOKEN`. Ese permiso alcanza a todos tus repositorios públicos.
4. Crea la variable de Actions `PUBLISH_WINGET` con el valor `true`.

Cada versión abrirá un pull request; estará disponible cuando Microsoft lo apruebe.

Cuando el paquete esté disponible, añade al README `winget install RenzoAL7.TerraDock` y avisa de que hay que abrir después una terminal nueva.

## Qué está probado

| Qué | Resultado |
| --- | --- |
| URL y suma de los archivos de Windows | Correcto |
| Manifiestos de winget contra los esquemas 1.28.0 de Microsoft | Correcto |
| Instalar con winget en Windows y trabajo `winget` | Sin probar |
