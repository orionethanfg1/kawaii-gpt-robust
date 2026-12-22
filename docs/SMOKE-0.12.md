# Pruebas manuales — 0.12.0-beta

Este checklist registra ejecuciones nuevas; los resultados vacíos significan **no ejecutado**, no aprobado.

## Registro de ejecución

| Fecha | Versión/revisión | SO y build | Proveedor/modelo | Resultado | Incidencias |
|---|---|---|---|---|---|
| | | | | | |

Use `PASS`, `FAIL`, `BLOCKED` o `NOT RUN` por prueba. Adjunte logs y pasos para reproducir cada `FAIL`; no incluya conversaciones ni documentos privados.

## Preparación segura

1. Use un perfil de prueba o haga una copia de seguridad de los datos de la app. No pruebe escritura/borrado con archivos personales.
2. Tenga disponible un proveedor local o remoto funcional y anote el modelo seleccionado. Para probar una falla del proveedor, hágalo por separado.
3. Use únicamente texto ficticio y un archivo de prueba que pueda borrar. Mantenga abiertos los logs de LM Studio/Ollama si valida una iniciativa.
4. Anote la versión visible en la app. No marque como aprobado ningún paso que no haya ejecutado en esta versión.

## P0 — Arranque, chat y UI

| ID | Pasos | Resultado esperado | Resultado |
|---|---|---|---|
| P0.1 | Inicie la app y abra Ajustes, Plugins y Biblioteca; cierre y vuelva a abrir cada panel. | Sin pantalla vacía, excepción visible ni bloqueo; cada panel conserva su navegación y controles. | |
| P0.2 | En una conversación nueva, envíe dos mensajes sencillos y espere a que terminen. | Una respuesta por turno, el indicador de generación se detiene y no aparece JSON/tool payload en la burbuja. | |
| P0.3 | Cambie un ajuste de texto, guárdelo, navegue a otro panel y vuelva. | El valor guardado persiste; escribir/editar no causa una congelación notable. | |
| P0.4 | En Plugins, inspeccione la lista, abra/cierre el detalle y cambie un estado solo si es seguro. | La vista no se rompe; el estado mostrado corresponde al resultado real, sin éxito falso. | |
| P0.5 | En Ajustes, ejecute «Pruebas del sistema». | Los checks cargan y reportan resultado; no aparece error al importar los módulos de routing, documentos, imagen, proveedor o STT. | |

## Continuación de respuestas y lectura documental

1. Envíe una solicitud que produzca una respuesta larga. Si hay un límite de salida configurable, use temporalmente uno bajo; restaure el valor al terminar.
2. Cuando la respuesta quede incompleta, use Continuar.
3. Compruebe que el texto continúa en la misma burbuja, sin repetir el inicio, duplicar mensajes ni incluir la instrucción interna de continuación como texto del usuario.
4. Adjunte un documento de prueba con un dato ficticio único y pregunte por ese dato. Compruebe la respuesta contra el archivo y que no se vuelque el documento entero sin necesidad.
5. Si el proveedor registra la petición, conserve solo el conteo/tamaño y el identificador de modelo; quite datos personales del log antes de compartirlo.

## B1-F — Archivos en carpetas administradas

### Pruebas automatizadas

```powershell
npx vitest run src/main/file-library.test.ts src/main/file-mutation-ticket.test.ts src/main/file-operations.test.ts src/main/path-boundary.test.ts src/main/ipc/files-ipc.test.ts
```

### Prueba manual en Electron

1. Añada mediante la app un `.txt` ficticio llamado `b1f-test.txt` (por ejemplo, con el texto `B1F-TEST-ONLY`) para que quede en una carpeta administrada. No use un documento personal.
2. En el chat, pida «Lista las carpetas administradas». Deben aparecer solo las raíces conocidas; no debe aparecer el texto del archivo ni iniciarse una lectura.
3. Pida listar la carpeta `user-uploads` usando la ruta exacta que devolvió la app. Debe listar elementos inmediatos y paginar bajo petición; no debe explorar otras carpetas automáticamente.
4. Pida leer `b1f-test.txt`. Verifique que el contenido leído coincide con el texto ficticio y que la lectura se realizó solo tras la petición explícita.
5. Pida renombrar el archivo y rechace la aprobación. Compruebe que no cambió. Repita la operación y apruébela; el nombre debe cambiar solo tras el éxito de la herramienta.
6. Solicite una edición pequeña. Antes de aprobar, compruebe que la tarjeta muestra el diff completo y la ruta. Rechace y verifique que el contenido queda intacto; repita y apruebe.
7. Con una aprobación de edición pendiente, cambie el original desde el explorador. La aprobación antigua debe rechazarse y exigir una propuesta nueva.
8. Pruebe mover/copiar a un destino existente. Debe rechazarse sin reemplazar el destino.
9. Pida una ruta fuera de las carpetas administradas para lectura y mutación. Ambas acciones deben rechazarse.
10. Revise el registro de auditoría en `userData/backups/file-audit.log`. Una operación rechazada no debe figurar como exitosa. Si la auditoría no puede escribirse, la app debe advertirlo explícitamente.

### Limpieza

- Cierre la app y borre únicamente los archivos ficticios creados para esta prueba, incluidos los nombres anterior/nuevo y cualquier copia.
- No borre el registro de auditoría ni carpetas completas; consérvelo si hubo un fallo.

## Evidencia de cierre B1-F

El cierre requiere build, pruebas automatizadas focalizadas y esta pasada manual en Electron. Registre aquí la ejecución; no se considera aprobado por tener el código o tests unitarios.
