import api from './axiosInstance';

export const getAllTags = async () => {
    const { data } = await api.get('/admin/tags');
    return data;
};

export const searchTags = async (keyword) => {
    const { data } = await api.get('/admin/tags/search', {
        params: { q: keyword },
    });
    return data;
};

export const createTag = async ({ name }) => {
    const { data } = await api.post('/admin/tags', { name });
    return data;
};

export const updateTag = async (tagUuid, { name }) => {
    const { data } = await api.put(`/admin/tags/${tagUuid}`, { name });
    return data;
};

export const deleteTag = async (tagUuid) => {
    const { data } = await api.delete(`/admin/tags/${tagUuid}`);
    return data;
};

export const getTagUsage = async (tagUuid) => {
    const { data } = await api.get(`/admin/tags/${tagUuid}/usage`);
    return data;
};
