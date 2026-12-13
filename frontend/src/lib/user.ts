const STORAGE_KEY = 'ticket-booking:user-id';

// user are mocked
// each browser gets a random id that sticks across reload
export const getUserId = () => {
	let id = localStorage.getItem(STORAGE_KEY);
	if (!id) {
		id = `user-${crypto.randomUUID().slice(0, 8)}`;
		localStorage.setItem(STORAGE_KEY, id);
	}

	return id;
};
