// Los errores de Postgres traen nombres de tablas, columnas y constraints
// ("transactions_cuotas_coherentes viola..."): son oro en el log del servidor y
// filtración de esquema en pantalla. Este helper deja el crudo del lado servidor
// y devuelve un mensaje en voseo para el usuario.

type PostgrestLikeError = { message: string; code?: string; details?: string | null }

export function dbError(error: PostgrestLikeError, contexto: string): string {
    console.error(`[db:${contexto}]`, error.code ?? '-', error.message, error.details ?? '')

    switch (error.code) {
        case '23505': // unique_violation
            return 'Ya existe un registro con esos datos.'
        case '23503': // foreign_key_violation
            return 'El dato relacionado ya no existe. Actualizá la página y probá de nuevo.'
        case '23514': // check_violation
            return 'Los datos no pasan las validaciones. Revisá los campos e intentá otra vez.'
        case '23502': // not_null_violation
            return 'Faltan campos obligatorios.'
        case '22001': // string_data_right_truncation
            return 'Alguno de los textos es demasiado largo.'
        case '42501': // insufficient_privilege (RLS)
            return 'No tenés permiso para hacer esto.'
        default:
            return 'No pudimos completar la operación. Probá de nuevo.'
    }
}
