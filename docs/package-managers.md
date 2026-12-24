# Homebrew y winget

| Canal | Estado |
| --- | --- |
| Homebrew | Publicado en [RenzoAL7/homebrew-tap](https://github.com/RenzoAL7/homebrew-tap) con v0.4.0. Se actualiza a mano hasta activar el workflow |
| winget | Preparado, sin enviar. `winget install` aún no funciona, y el README no lo menciona |

`scripts/package-managers.mjs` genera la fórmula y los tres manifiestos a partir del `checksums.txt` de una release. Solo escribe archivos, no publica nada:

```sh
gh release download v0.4.0 --repo RenzoAL7/TerraDock --pattern checksums.txt --dir /tmp/terradock
node scripts/package-managers.mjs v0.4.0 /tmp/terradock/checksums.txt /tmp/terradock
```

## Decisiones

**Fórmula, no cask.** Homebrew pone en cuarentena lo que instala como cask, y macOS bloquea entonces un binario sin firmar de Apple. Las fórmulas no pasan por ahí. Comprobado con el mismo archivo de v0.3.0 en macOS 27 y Homebrew 7.0.22: el cask deja `com.apple.quarantine` en el binario; la fórmula, no, y TerraDock arranca sin avisos. Homebrew lo explica en su [modelo de seguridad](https://docs.brew.sh/Homebrew-Security-and-Supply-Chain#casks-have-a-different-trust-model).

**Tap propio, no homebrew-core.** El repositorio oficial exige [compilar desde el código](https://docs.brew.sh/Acceptable-Formulae) y [notoriedad](https://docs.brew.sh/Package-Acceptance-Policy#notability): 225 estrellas, 90 forks o 90 observadores si lo propone el propio autor. Al instalar con el nombre completo (`RenzoAL7/tap/terradock`), Homebrew añade el tap y [confía solo en esa fórmula](https://docs.brew.sh/Tap-Trust).

**winget, como zip portable.** [winget-pkgs](https://github.com/microsoft/winget-pkgs/blob/master/doc/FirstContribution.md) pide tres archivos por versión, una versión por pull request, URL fija y aceptar el CLA de Microsoft. No exige firma, pero analiza el binario con antivirus y una persona revisa la propuesta.

**SmartScreen, sin comprobar en Windows.** Según el [código de winget](https://github.com/microsoft/winget-cli/blob/v1.30.320/src/AppInstallerCLICore/Workflows/DownloadFlow.cpp), las descargas de su catálogo con la suma correcta se marcan como sitio de confianza, no como «Internet», así que el aviso no debería salir. En Windows 11, [Smart App Control](https://learn.microsoft.com/windows/apps/package-and-deploy/smartscreen-reputation) puede bloquear igualmente un programa sin firmar.

## Actualizar Homebrew

A mano: genera la fórmula con el script y súbela al tap como `Formula/terradock.rb`.

Para que lo haga el workflow:

1. Crea un token *fine-grained* con acceso solo a `RenzoAL7/homebrew-tap` y permiso **Contents: Read and write**. Guárdalo en TerraDock como secreto `HOMEBREW_TAP_TOKEN`.
2. Crea en TerraDock la variable de Actions `PUBLISH_HOMEBREW` con el valor `true`.

Desde entonces, cada etiqueta `vX.Y.Z` genera la fórmula, la instala y la prueba en macOS, y solo después la sube al tap.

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
| Fórmula v0.3.0 y v0.4.0 en macOS ARM: `install`, `upgrade`, `test`, `style` y `audit --strict --online` | Correcto |
| `brew install RenzoAL7/tap/terradock` desde el tap público, en macOS ARM | Correcto |
| URL y suma de los archivos de macOS, Linux y Windows | Correcto |
| Manifiestos de winget contra los esquemas 1.28.0 de Microsoft | Correcto |
| Pasos del trabajo `homebrew`, ejecutados en local contra un tap de prueba | Correcto |
| Instalar la fórmula en macOS Intel o en Linux | Sin probar |
| Instalar con winget en Windows y trabajo `winget` | Sin probar |
