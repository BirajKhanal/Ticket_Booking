import type { ApiError } from '../api/client';

export const friendlyError = (error: ApiError) => {
	switch (error.code) {
		case 'SOLD_OUT':
			return `${error.message}. Lower the quantity and try again`;
		case 'NETWORK_ERROR':
			return 'Couldnt reach the server. Hit book again, you wont be charged twice';
		default:
			return 'Something went wrong, try again';
	}
};
