import { HttpErrorResponse } from '@angular/common/http';
import { firstValueFrom, Observable } from 'rxjs';
import { ACCESS_ERROR, NOT_FOUND_ERROR, OFFLINE_ERROR, PROTECTION_ERROR } from '../../common/errors';

export type RequestError = Error & { status?: number; text?: string; };

function createError(status: number, data: string | { error: string; }): Error {
	if (status > 500 && status < 600) {
		return new Error(PROTECTION_ERROR);
	} else if (status === 403) {
		return new Error(ACCESS_ERROR);
	} else if (status === 404) {
		return new Error(NOT_FOUND_ERROR);
	} else if (typeof data === 'string') {
		return new Error(data || OFFLINE_ERROR);
	} else {
		return new Error((data && data.error) || OFFLINE_ERROR);
	}
}

export function observableToPromise<T>(observable: Observable<T>) {
	return firstValueFrom(observable)
		.catch(({ status, error }: HttpErrorResponse) => {
			const text = error && error.text;

			try {
				error = JSON.parse(error);
			} catch { }

			const e: RequestError = createError(status || 0, error);
			e.status = status;
			e.text = text;
			throw e;
		});
}
